<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=UTF-8');

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
if ($method !== 'POST') {
    http_response_code(404);
    echo json_encode(['success' => false, 'message' => 'Resource not found']);
    exit;
}

// Load runtime relay secrets injected during CI/CD (never commit mail-dispatch.env.php to Git)
$envConfig = [];
$envFile = __DIR__ . '/mail-dispatch.env.php';
if (is_file($envFile)) {
    $loaded = require $envFile;
    if (is_array($loaded)) {
        $envConfig = $loaded;
    }
}

$getCfg = static function (string $key, string $default = '') use ($envConfig): string {
    if (isset($envConfig[$key]) && is_string($envConfig[$key]) && trim($envConfig[$key]) !== '') {
        return trim($envConfig[$key]);
    }
    $envVal = getenv($key);
    return is_string($envVal) && trim($envVal) !== '' ? trim($envVal) : $default;
};

$emailUser = $getCfg('EMAIL_USER', 'gnbmailsender@gmail.com');
$emailPass = $getCfg('EMAIL_PASS', '');
$emailHost = $getCfg('EMAIL_HOST', 'smtp.gmail.com');
$emailFromDefault = $getCfg('EMAIL_FROM', 'Avora Bank <' . $emailUser . '>');
$relaySecret = $getCfg('EMAIL_RELAY_SECRET', $emailPass);

if ($emailPass === '' || $relaySecret === '') {
    http_response_code(503);
    echo json_encode([
        'success' => false,
        'message' => 'Mail relay not configured on Hostinger: set EMAIL_USER and EMAIL_PASS secrets.',
    ]);
    exit;
}

$rawBody = file_get_contents('php://input');
if ($rawBody === false) {
    $rawBody = '';
}

$tsHeader = $_SERVER['HTTP_X_AVORA_MAIL_TS'] ?? '';
$sigHeader = trim((string)($_SERVER['HTTP_X_AVORA_MAIL_SIG'] ?? ''));

if ($tsHeader === '' || $sigHeader === '' || !is_numeric($tsHeader)) {
    http_response_code(403);
    echo json_encode(['success' => false, 'message' => 'Forbidden']);
    exit;
}

$tsMs = (float)$tsHeader;
$nowMs = microtime(true) * 1000.0;
if (abs($nowMs - $tsMs) > 5 * 60 * 1000) {
    http_response_code(403);
    echo json_encode(['success' => false, 'message' => 'Forbidden']);
    exit;
}

$expectedSig = hash_hmac('sha256', $tsHeader . '.' . $rawBody, $relaySecret);
if (!hash_equals($expectedSig, $sigHeader)) {
    http_response_code(403);
    echo json_encode(['success' => false, 'message' => 'Forbidden']);
    exit;
}

$payload = json_decode($rawBody ?: '{}', true);
if (!is_array($payload)) {
    http_response_code(400);
    echo json_encode(['success' => false, 'message' => 'Invalid JSON payload']);
    exit;
}

$toRaw = (string)($payload['to'] ?? '');
$toParts = preg_split('/[,;]+/', $toRaw) ?: [];
$toList = [];
foreach ($toParts as $item) {
    $addr = trim($item);
    if ($addr !== '' && filter_var($addr, FILTER_VALIDATE_EMAIL)) {
        $toList[] = $addr;
    }
}

$subject = (string)($payload['subject'] ?? '');
$html = (string)($payload['html'] ?? '');
$text = isset($payload['text']) ? (string)$payload['text'] : '';
$fromHeader = isset($payload['from']) && trim((string)$payload['from']) !== ''
    ? trim((string)$payload['from'])
    : $emailFromDefault;

if (count($toList) === 0 || $subject === '' || $html === '') {
    http_response_code(400);
    echo json_encode(['success' => false, 'message' => 'Invalid email payload']);
    exit;
}

function parseAddress(string $raw, string $fallbackEmail): array {
    if (preg_match('/^(.*?)\s*<([^>]+)>$/', trim($raw), $m)) {
        $name = trim($m[1], " \t\n\r\0\x0B\"'");
        return ['name' => $name !== '' ? $name : 'Avora Bank', 'email' => trim($m[2])];
    }
    $clean = trim($raw);
    return [
        'name' => 'Avora Bank',
        'email' => filter_var($clean, FILTER_VALIDATE_EMAIL) ? $clean : $fallbackEmail,
    ];
}

function encodeHeaderUtf8(string $str): string {
    if (preg_match('/^[\x20-\x7E]*$/', $str)) {
        return $str;
    }
    return '=?UTF-8?B?' . base64_encode($str) . '?=';
}

function readSmtpResponse($socket): array {
    $lines = [];
    while (($line = fgets($socket, 2048)) !== false) {
        $trimmed = rtrim($line, "\r\n");
        $lines[] = $trimmed;
        if (preg_match('/^(\d{3}) (.*)$/', $trimmed, $m)) {
            return ['code' => (int)$m[1], 'text' => implode("\n", $lines)];
        }
    }
    throw new RuntimeException('SMTPS connection closed unexpectedly');
}

function sendSmtpCommand($socket, string $cmd, array $expectedCodes, bool $redact = false): array {
    if (fwrite($socket, $cmd . "\r\n") === false) {
        throw new RuntimeException('Failed writing to SMTPS socket');
    }
    $resp = readSmtpResponse($socket);
    if (!in_array($resp['code'], $expectedCodes, true)) {
        $label = $redact ? '[AUTH]' : explode(' ', $cmd)[0];
        throw new RuntimeException('SMTP ' . $label . ' rejected (' . $resp['code'] . '): ' . substr($resp['text'], 0, 180));
    }
    return $resp;
}

try {
    $context = stream_context_create([
        'ssl' => [
            'verify_peer' => true,
            'verify_peer_name' => true,
            'peer_name' => $emailHost,
        ],
    ]);

    $socket = @stream_socket_client(
        'ssl://' . $emailHost . ':465',
        $errno,
        $errstr,
        12,
        STREAM_CLIENT_CONNECT,
        $context
    );

    if (!$socket) {
        throw new RuntimeException('SMTPS connect failed: ' . $errstr . ' (' . $errno . ')');
    }

    stream_set_timeout($socket, 12);

    $greeting = readSmtpResponse($socket);
    if ($greeting['code'] !== 220) {
        throw new RuntimeException('Unexpected SMTP greeting (' . $greeting['code'] . ')');
    }

    sendSmtpCommand($socket, 'EHLO avorabank.com', [250]);
    sendSmtpCommand($socket, 'AUTH LOGIN', [334]);
    sendSmtpCommand($socket, base64_encode($emailUser), [334], true);
    sendSmtpCommand($socket, base64_encode($emailPass), [235], true);

    $sender = parseAddress($fromHeader, $emailUser);
    $envelopeFrom = $sender['email'];
    sendSmtpCommand($socket, 'MAIL FROM:<' . $envelopeFrom . '>', [250]);

    foreach ($toList as $rcpt) {
        sendSmtpCommand($socket, 'RCPT TO:<' . $rcpt . '>', [250, 251]);
    }

    sendSmtpCommand($socket, 'DATA', [354]);

    $boundary = '----=_AvoraPart_' . bin2hex(random_bytes(12));
    $msgId = '<' . bin2hex(random_bytes(12)) . '@avorabank.com>';
    $plainText = $text !== ''
        ? $text
        : trim((string)preg_replace('/\s+/', ' ', strip_tags((string)preg_replace('/<style[\s\S]*?<\/style>/i', ' ', $html))));

    $fromFormatted = $sender['name'] !== ''
        ? encodeHeaderUtf8($sender['name']) . ' <' . $envelopeFrom . '>'
        : $envelopeFrom;

    $mimeLines = [
        'From: ' . $fromFormatted,
        'To: ' . implode(', ', $toList),
        'Subject: ' . encodeHeaderUtf8($subject),
        'Date: ' . gmdate('r'),
        'Message-ID: ' . $msgId,
        'MIME-Version: 1.0',
        'Content-Type: multipart/alternative; boundary="' . $boundary . '"',
        '',
        '--' . $boundary,
        'Content-Type: text/plain; charset="UTF-8"',
        'Content-Transfer-Encoding: base64',
        '',
        rtrim(chunk_split(base64_encode($plainText), 76, "\r\n"), "\r\n"),
        '',
        '--' . $boundary,
        'Content-Type: text/html; charset="UTF-8"',
        'Content-Transfer-Encoding: base64',
        '',
        rtrim(chunk_split(base64_encode($html), 76, "\r\n"), "\r\n"),
        '',
        '--' . $boundary . '--',
        '',
    ];

    $rawMime = str_replace("\r\n.", "\r\n..", implode("\r\n", $mimeLines));
    fwrite($socket, $rawMime . "\r\n.\r\n");

    $dataResp = readSmtpResponse($socket);
    if ($dataResp['code'] !== 250) {
        throw new RuntimeException('SMTP DATA rejected (' . $dataResp['code'] . ')');
    }

    @fwrite($socket, "QUIT\r\n");
    @fclose($socket);

    echo json_encode([
        'success' => true,
        'delivered' => true,
        'provider' => 'Avora-Hostinger-PHP-SMTPS-465',
    ]);
} catch (Throwable $e) {
    if (isset($socket) && is_resource($socket)) {
        @fclose($socket);
    }
    http_response_code(502);
    echo json_encode([
        'success' => false,
        'delivered' => false,
        'message' => $e->getMessage(),
    ]);
}
