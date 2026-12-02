import { NextRequest, NextResponse } from 'next/server';
import tls from 'tls';
import crypto from 'crypto';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 20;

interface RelayPayload {
  to: string;
  subject: string;
  html: string;
  text?: string;
  from?: string;
}

function parseEmailAddress(raw: string): { name: string; email: string } {
  const m = String(raw || '').match(/^(.*?)\s*<([^>]+)>$/);
  if (m) {
    return {
      name: m[1].replace(/^["']|["']$/g, '').trim() || 'Avora Bank',
      email: m[2].trim(),
    };
  }
  const clean = String(raw || '').trim();
  return { name: 'Avora Bank', email: clean };
}

function encodeHeaderUtf8(str: string): string {
  if (/^[\x20-\x7E]*$/.test(str)) return str;
  return `=?UTF-8?B?${Buffer.from(str, 'utf8').toString('base64')}?=`;
}

function wrapBase64(b64: string): string {
  return b64.replace(/.{1,76}/g, '$&\r\n').replace(/\r\n$/, '');
}

/**
 * Zero-dependency RFC 5321/5322 Gmail SMTPS (Port 465 Implicit TLS) client.
 * Works natively inside Vercel's Node.js runtime where outbound port 465 is open.
 */
async function sendViaGmailSmtps465(params: {
  host: string;
  port: number;
  user: string;
  pass: string;
  fromHeader: string;
  toList: string[];
  subject: string;
  html: string;
  text?: string;
}): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    let settled = false;
    const finish = (err?: Error) => {
      if (settled) return;
      settled = true;
      try {
        socket.destroy();
      } catch {}
      if (err) reject(err);
      else resolve();
    };

    const socket = tls.connect(
      {
        host: params.host,
        port: params.port,
        servername: params.host,
        rejectUnauthorized: true,
      },
      () => {
        // Connected; wait for 220 server greeting
      }
    );

    socket.setTimeout(12000, () => {
      finish(new Error('SMTPS socket timed out connecting to mail server'));
    });
    socket.on('error', (err) => finish(err));

    let buffer = '';
    let waitingResolve: ((resp: { code: number; text: string }) => void) | null = null;
    let waitingReject: ((err: Error) => void) | null = null;

    const readResponse = (): Promise<{ code: number; text: string }> => {
      return new Promise((res, rej) => {
        waitingResolve = res;
        waitingReject = rej;
        processBuffer();
      });
    };

    const processBuffer = () => {
      if (!waitingResolve) return;
      const lines = buffer.split(/\r?\n/);
      // Keep last incomplete line in buffer
      buffer = lines.pop() ?? '';
      const collected: string[] = [];
      for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        if (!line) continue;
        collected.push(line);
        // Final line of an SMTP reply has a space after the 3-digit status code (e.g. "250 OK"), not a hyphen ("250-...")
        const match = line.match(/^(\d{3}) (.*)$/);
        if (match) {
          const remaining = lines.slice(i + 1);
          if (remaining.length > 0) {
            buffer = remaining.join('\r\n') + (buffer ? `\r\n${buffer}` : '');
          }
          const cb = waitingResolve;
          waitingResolve = null;
          waitingReject = null;
          cb({ code: Number(match[1]), text: collected.join('\n') });
          return;
        }
      }
      // Incomplete multi-line response; put collected lines back
      if (collected.length > 0) {
        buffer = collected.join('\r\n') + '\r\n' + buffer;
      }
    };

    socket.on('data', (chunk) => {
      buffer += chunk.toString('utf8');
      processBuffer();
    });

    socket.on('close', () => {
      if (waitingReject && !settled) {
        waitingReject(new Error('SMTPS connection closed unexpectedly'));
      }
    });

    const sendCmd = async (cmd: string, expectedCodes: number[], redactInErr = false) => {
      socket.write(`${cmd}\r\n`);
      const resp = await readResponse();
      if (!expectedCodes.includes(resp.code)) {
        throw new Error(
          `SMTP ${redactInErr ? '[AUTH]' : cmd.split(' ')[0]} rejected (${resp.code}): ${resp.text.slice(0, 180)}`
        );
      }
      return resp;
    };

    (async () => {
      const greeting = await readResponse();
      if (greeting.code !== 220) {
        throw new Error(`Unexpected SMTP greeting (${greeting.code}): ${greeting.text}`);
      }

      await sendCmd('EHLO avorabank.com', [250]);
      await sendCmd('AUTH LOGIN', [334]);
      await sendCmd(Buffer.from(params.user, 'utf8').toString('base64'), [334], true);
      await sendCmd(Buffer.from(params.pass, 'utf8').toString('base64'), [235], true);

      const sender = parseEmailAddress(params.fromHeader);
      const envelopeFrom = sender.email || params.user;
      await sendCmd(`MAIL FROM:<${envelopeFrom}>`, [250]);

      for (const rcpt of params.toList) {
        await sendCmd(`RCPT TO:<${rcpt}>`, [250, 251]);
      }

      await sendCmd('DATA', [354]);

      const boundary = `----=_AvoraPart_${crypto.randomBytes(12).toString('hex')}`;
      const msgId = `<${crypto.randomBytes(12).toString('hex')}@avorabank.com>`;
      const plainText =
        params.text ||
        params.html
          .replace(/<style[\s\S]*?<\/style>/gi, ' ')
          .replace(/<[^>]+>/g, ' ')
          .replace(/\s+/g, ' ')
          .trim();

      const mimeLines = [
        `From: ${sender.name ? `${encodeHeaderUtf8(sender.name)} <${envelopeFrom}>` : envelopeFrom}`,
        `To: ${params.toList.join(', ')}`,
        `Subject: ${encodeHeaderUtf8(params.subject)}`,
        `Date: ${new Date().toUTCString()}`,
        `Message-ID: ${msgId}`,
        `MIME-Version: 1.0`,
        `Content-Type: multipart/alternative; boundary="${boundary}"`,
        ``,
        `--${boundary}`,
        `Content-Type: text/plain; charset="UTF-8"`,
        `Content-Transfer-Encoding: base64`,
        ``,
        wrapBase64(Buffer.from(plainText, 'utf8').toString('base64')),
        ``,
        `--${boundary}`,
        `Content-Type: text/html; charset="UTF-8"`,
        `Content-Transfer-Encoding: base64`,
        ``,
        wrapBase64(Buffer.from(params.html, 'utf8').toString('base64')),
        ``,
        `--${boundary}--`,
        ``,
      ];

      // RFC 5321 dot-stuffing
      const rawData = mimeLines.join('\r\n').replace(/\r\n\./g, '\r\n..');
      socket.write(`${rawData}\r\n.\r\n`);

      const dataResp = await readResponse();
      if (dataResp.code !== 250) {
        throw new Error(`SMTP DATA rejected (${dataResp.code}): ${dataResp.text.slice(0, 180)}`);
      }

      try {
        socket.write('QUIT\r\n');
      } catch {}
      finish();
    })().catch((err) => finish(err instanceof Error ? err : new Error(String(err))));
  });
}

function verifySignedRequest(rawBody: string, timestampHeader: string | null, signatureHeader: string | null, secret: string): boolean {
  if (!timestampHeader || !signatureHeader || !secret) return false;
  const ts = Number(timestampHeader);
  if (!Number.isFinite(ts) || Math.abs(Date.now() - ts) > 5 * 60 * 1000) {
    return false;
  }
  const expected = crypto
    .createHmac('sha256', secret)
    .update(`${timestampHeader}.${rawBody}`)
    .digest('hex');

  const sigBuf = Buffer.from(signatureHeader.trim(), 'utf8');
  const expBuf = Buffer.from(expected, 'utf8');
  if (sigBuf.length !== expBuf.length) return false;
  return crypto.timingSafeEqual(sigBuf, expBuf);
}

export async function POST(req: NextRequest) {
  try {
    const emailUser = (process.env.EMAIL_USER || 'gnbmailsender@gmail.com').trim();
    const emailPass = (process.env.EMAIL_PASS || '').trim();
    const emailHost = (process.env.EMAIL_HOST || 'smtp.gmail.com').trim();
    const relaySecret = (process.env.EMAIL_RELAY_SECRET || emailPass).trim();

    if (!emailPass || !relaySecret) {
      return NextResponse.json(
        {
          success: false,
          message: 'Mail relay not configured: set EMAIL_USER and EMAIL_PASS in Vercel Environment Variables.',
        },
        { status: 503 }
      );
    }

    const rawBody = await req.text();
    const tsHeader = req.headers.get('x-avora-mail-ts');
    const sigHeader = req.headers.get('x-avora-mail-sig');

    if (!verifySignedRequest(rawBody, tsHeader, sigHeader, relaySecret)) {
      return NextResponse.json({ success: false, message: 'Forbidden' }, { status: 403 });
    }

    const body: RelayPayload = JSON.parse(rawBody || '{}');
    const toList = String(body.to || '')
      .split(/[,;]+/)
      .map((s) => s.trim())
      .filter((s) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s));

    if (toList.length === 0 || !body.subject || !body.html) {
      return NextResponse.json({ success: false, message: 'Invalid email payload' }, { status: 400 });
    }

    const fromHeader = body.from || process.env.EMAIL_FROM || `Avora Bank <${emailUser}>`;

    await sendViaGmailSmtps465({
      host: emailHost,
      port: 465,
      user: emailUser,
      pass: emailPass,
      fromHeader,
      toList,
      subject: String(body.subject),
      html: String(body.html),
      text: body.text ? String(body.text) : undefined,
    });

    return NextResponse.json({
      success: true,
      delivered: true,
      provider: 'Avora-Gmail-SMTPS-465',
    });
  } catch (err: any) {
    console.error('[AvoraMailRelay] Delivery error:', err?.message || err);
    return NextResponse.json(
      {
        success: false,
        delivered: false,
        message: err?.message || 'SMTPS delivery failed',
      },
      { status: 502 }
    );
  }
}

export async function GET() {
  // Never leak secrets or relay details on public GET probes
  return NextResponse.json({ success: false, message: 'Resource not found' }, { status: 404 });
}
