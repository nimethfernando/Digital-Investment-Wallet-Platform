import nodemailer from 'nodemailer';
import crypto from 'crypto';
import { config } from '../../config';
import { prisma } from '../../lib/prisma';

export interface EmailAttachment {
  filename: string;
  content: Buffer | string;
  contentType?: string;
}

export interface EmailOptions {
  to: string;
  subject: string;
  html: string;
  text?: string;
  attachments?: EmailAttachment[];
  /** When true (e.g. email verification / password reset), awaits real delivery and reports true/false accurately */
  awaitDelivery?: boolean;
}

export interface EmailDeliveryResult {
  delivered: boolean;
  provider: string;
  error?: string;
}

export interface NotificationProvider {
  name: string;
  sendEmail(options: EmailOptions): Promise<boolean>;
  sendEmailDetailed(options: EmailOptions): Promise<EmailDeliveryResult>;
  sendAdminAlert(subject: string, message: string, meta?: Record<string, any>): Promise<boolean>;
}

const REQUIRED_ADMIN_EMAIL = 'avorabank@gmail.com';

function parseSender(fromRaw: string): { name: string; email: string } {
  const match = String(fromRaw || '').match(/^(.*?)\s*<([^>]+)>$/);
  if (match) {
    return {
      name: match[1].replace(/^["']|["']$/g, '').trim() || 'Avora Bank',
      email: match[2].trim(),
    };
  }
  const clean = String(fromRaw || '').trim();
  return {
    name: 'Avora Bank',
    email: clean.includes('@') ? clean : config.email.user || 'gnbmailsender@gmail.com',
  };
}

export class SmtpNotificationProvider implements NotificationProvider {
  name = 'HybridEmailNotificationProvider';
  private transporter: nodemailer.Transporter | null = null;
  private sslFallbackTransporter: nodemailer.Transporter | null = null;

  constructor() {
    const user = config.email.user;
    const pass = config.email.pass;
    const host = config.email.host || 'smtp.gmail.com';
    const port = Number(config.email.port) || 587;

    if (user && pass) {
      this.transporter = nodemailer.createTransport({
        host,
        port,
        secure: port === 465,
        auth: { user, pass },
        connectionTimeout: 8000,
        greetingTimeout: 8000,
        socketTimeout: 12000,
      });

      if (port !== 465) {
        this.sslFallbackTransporter = nodemailer.createTransport({
          host,
          port: 465,
          secure: true,
          auth: { user, pass },
          connectionTimeout: 8000,
          greetingTimeout: 8000,
          socketTimeout: 12000,
        });
      }
      console.log(`[NotificationProvider] SMTP initialized successfully with user: ${user} (${host}:${port})`);
    } else {
      console.warn('[NotificationProvider] EMAIL_USER / EMAIL_PASS not set. Relying on HTTPS email API if configured.');
    }

    const activeHttps: string[] = [];
    if (config.email.resendApiKey) activeHttps.push('Resend');
    if (config.email.brevoApiKey) activeHttps.push('Brevo');
    if (config.email.sendgridApiKey) activeHttps.push('SendGrid');
    if (config.email.webhookUrl) activeHttps.push('HTTPS-Webhook');
    if (activeHttps.length > 0) {
      console.log(`[NotificationProvider] HTTPS (Port 443) email transport(s) active: ${activeHttps.join(', ')}`);
    }
  }

  /**
   * Load optional HTTPS email provider keys from env vars or Admin CMS settings (allowing zero-redeploy configuration).
   */
  private async resolveRuntimeEmailKeys() {
    let cmsMap: Record<string, string> = {};
    try {
      const rows = await prisma.cmsSetting.findMany({
        where: {
          key: {
            in: [
              'email_resend_api_key',
              'email_resend_from',
              'email_brevo_api_key',
              'email_sendgrid_api_key',
              'email_webhook_url',
              'email_webhook_secret',
            ],
          },
        },
      });
      for (const r of rows) {
        if (r.value) cmsMap[r.key] = String(r.value).trim();
      }
    } catch {
      // ignore transient DB read issues
    }

    return {
      resendApiKey: config.email.resendApiKey || cmsMap.email_resend_api_key || '',
      resendFrom: config.email.resendFrom || cmsMap.email_resend_from || '',
      brevoApiKey: config.email.brevoApiKey || cmsMap.email_brevo_api_key || '',
      sendgridApiKey: config.email.sendgridApiKey || cmsMap.email_sendgrid_api_key || '',
      webhookUrl: config.email.webhookUrl || cmsMap.email_webhook_url || '',
      webhookSecret: config.email.webhookSecret || cmsMap.email_webhook_secret || '',
    };
  }

  getAdminRecipients(): string[] {
    const rawList = [config.email.adminNotify, REQUIRED_ADMIN_EMAIL]
      .filter(Boolean)
      .flatMap((entry) => String(entry).split(/[,;]+/))
      .map((e) => e.trim())
      .filter((e) => e.includes('@'));

    const seen = new Set<string>();
    const deduped: string[] = [];
    for (const addr of rawList) {
      const lower = addr.toLowerCase();
      if (!seen.has(lower)) {
        seen.add(lower);
        deduped.push(addr);
      }
    }
    return deduped;
  }

  async verifySmtpConnection(): Promise<{
    ok: boolean;
    user: string;
    adminRecipients: string[];
    httpsProviders: string[];
    smtpOk: boolean;
    error?: string;
  }> {
    const adminRecipients = this.getAdminRecipients();
    const keys = await this.resolveRuntimeEmailKeys();
    const httpsProviders: string[] = [];
    if (keys.resendApiKey) httpsProviders.push('Resend API (HTTPS:443)');
    if (keys.brevoApiKey) httpsProviders.push('Brevo API (HTTPS:443)');
    if (keys.sendgridApiKey) httpsProviders.push('SendGrid API (HTTPS:443)');
    if (keys.webhookUrl) httpsProviders.push('Custom Email Webhook / Apps Script (HTTPS:443)');
    if (config.email.mailRelayUrl && config.email.mailRelaySecret) {
      httpsProviders.push(`Avora Self-Hosted Relay (${config.email.mailRelayUrl})`);
    }

    let smtpOk = false;
    let smtpErr: string | undefined;
    if (this.transporter) {
      try {
        await Promise.race([
          this.transporter.verify(),
          new Promise<never>((_, reject) => setTimeout(() => reject(new Error('SMTP verify timed out (port may be blocked by host firewall)')), 8000)),
        ]);
        smtpOk = true;
      } catch (err: any) {
        smtpErr = err?.message || String(err);
      }
    } else {
      smtpErr = 'SMTP transporter not configured';
    }

    return {
      ok: httpsProviders.length > 0 || smtpOk,
      user: config.email.user,
      adminRecipients,
      httpsProviders,
      smtpOk,
      error: httpsProviders.length > 0 || smtpOk ? undefined : smtpErr,
    };
  }

  private async trySendViaResend(
    apiKey: string,
    fromRaw: string,
    options: EmailOptions
  ): Promise<EmailDeliveryResult> {
    try {
      const toList = options.to
        .split(/[,;]+/)
        .map((s) => s.trim())
        .filter(Boolean);
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: fromRaw,
          to: toList,
          subject: options.subject,
          html: options.html,
          ...(options.text ? { text: options.text } : {}),
          ...(options.attachments && options.attachments.length > 0
            ? {
                attachments: options.attachments.map((att) => ({
                  filename: att.filename,
                  content: Buffer.isBuffer(att.content)
                    ? att.content.toString('base64')
                    : Buffer.from(att.content, 'utf8').toString('base64'),
                })),
              }
            : {}),
        }),
        signal: AbortSignal.timeout(10000),
      });

      if (!res.ok) {
        const body = await res.text().catch(() => '');
        return { delivered: false, provider: 'Resend', error: `HTTP ${res.status}: ${body.slice(0, 220)}` };
      }
      return { delivered: true, provider: 'Resend' };
    } catch (err: any) {
      return { delivered: false, provider: 'Resend', error: err?.message || String(err) };
    }
  }

  private async trySendViaBrevo(
    apiKey: string,
    fromRaw: string,
    options: EmailOptions
  ): Promise<EmailDeliveryResult> {
    try {
      const sender = parseSender(fromRaw);
      const toList = options.to
        .split(/[,;]+/)
        .map((s) => s.trim())
        .filter(Boolean)
        .map((email) => ({ email }));

      const res = await fetch('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: {
          'api-key': apiKey,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          sender: { name: sender.name, email: sender.email },
          to: toList,
          subject: options.subject,
          htmlContent: options.html,
          ...(options.text ? { textContent: options.text } : {}),
          ...(options.attachments && options.attachments.length > 0
            ? {
                attachment: options.attachments.map((att) => ({
                  name: att.filename,
                  content: Buffer.isBuffer(att.content)
                    ? att.content.toString('base64')
                    : Buffer.from(att.content, 'utf8').toString('base64'),
                })),
              }
            : {}),
        }),
        signal: AbortSignal.timeout(10000),
      });

      if (!res.ok) {
        const body = await res.text().catch(() => '');
        return { delivered: false, provider: 'Brevo', error: `HTTP ${res.status}: ${body.slice(0, 220)}` };
      }
      return { delivered: true, provider: 'Brevo' };
    } catch (err: any) {
      return { delivered: false, provider: 'Brevo', error: err?.message || String(err) };
    }
  }

  private async trySendViaSendGrid(
    apiKey: string,
    fromRaw: string,
    options: EmailOptions
  ): Promise<EmailDeliveryResult> {
    try {
      const sender = parseSender(fromRaw);
      const toList = options.to
        .split(/[,;]+/)
        .map((s) => s.trim())
        .filter(Boolean)
        .map((email) => ({ email }));

      const res = await fetch('https://api.sendgrid.com/v3/mail/send', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          personalizations: [{ to: toList }],
          from: { email: sender.email, name: sender.name },
          subject: options.subject,
          content: [
            ...(options.text ? [{ type: 'text/plain', value: options.text }] : []),
            { type: 'text/html', value: options.html },
          ],
        }),
        signal: AbortSignal.timeout(10000),
      });

      if (!res.ok) {
        const body = await res.text().catch(() => '');
        return { delivered: false, provider: 'SendGrid', error: `HTTP ${res.status}: ${body.slice(0, 220)}` };
      }
      return { delivered: true, provider: 'SendGrid' };
    } catch (err: any) {
      return { delivered: false, provider: 'SendGrid', error: err?.message || String(err) };
    }
  }

  private async trySendViaWebhook(
    webhookUrl: string,
    webhookSecret: string,
    fromRaw: string,
    options: EmailOptions
  ): Promise<EmailDeliveryResult> {
    try {
      const res = await fetch(webhookUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(webhookSecret ? { 'X-Webhook-Secret': webhookSecret } : {}),
        },
        body: JSON.stringify({
          secret: webhookSecret || undefined,
          from: fromRaw,
          to: options.to,
          subject: options.subject,
          html: options.html,
          text: options.text || undefined,
        }),
        redirect: 'follow',
        signal: AbortSignal.timeout(12000),
      });

      if (!res.ok) {
        const body = await res.text().catch(() => '');
        return { delivered: false, provider: 'HTTPS-Webhook', error: `HTTP ${res.status}: ${body.slice(0, 220)}` };
      }
      return { delivered: true, provider: 'HTTPS-Webhook' };
    } catch (err: any) {
      return { delivered: false, provider: 'HTTPS-Webhook', error: err?.message || String(err) };
    }
  }

  private async trySendViaAvoraRelay(
    fromRaw: string,
    options: EmailOptions
  ): Promise<EmailDeliveryResult> {
    const relayUrl = config.email.mailRelayUrl;
    const relaySecret = config.email.mailRelaySecret;
    if (!relayUrl || !relaySecret) {
      return { delivered: false, provider: 'Avora-Self-Relay', error: 'Relay URL or secret not configured' };
    }
    try {
      const rawBody = JSON.stringify({
        from: fromRaw,
        to: options.to,
        subject: options.subject,
        html: options.html,
        text: options.text || undefined,
      });
      const ts = String(Date.now());
      const sig = crypto
        .createHmac('sha256', relaySecret)
        .update(`${ts}.${rawBody}`)
        .digest('hex');

      const res = await fetch(relayUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Avora-Mail-Ts': ts,
          'X-Avora-Mail-Sig': sig,
        },
        body: rawBody,
        signal: AbortSignal.timeout(15000),
      });

      if (!res.ok) {
        const body = await res.text().catch(() => '');
        return {
          delivered: false,
          provider: 'Avora-Self-Relay',
          error: `HTTP ${res.status}: ${body.slice(0, 220)}`,
        };
      }
      return { delivered: true, provider: 'Avora-Self-Relay (Gmail SMTPS:465)' };
    } catch (err: any) {
      return { delivered: false, provider: 'Avora-Self-Relay', error: err?.message || String(err) };
    }
  }

  private async trySendViaSmtp(fromAddress: string, options: EmailOptions): Promise<EmailDeliveryResult> {
    if (!this.transporter) {
      return { delivered: false, provider: 'SMTP', error: 'SMTP credentials (EMAIL_USER/EMAIL_PASS) not configured' };
    }

    const sendWith = async (transporter: nodemailer.Transporter, label: string): Promise<EmailDeliveryResult> => {
      try {
        const mailPromise = transporter.sendMail({
          from: fromAddress,
          to: options.to,
          subject: options.subject,
          html: options.html,
          text: options.text,
          ...(options.attachments && options.attachments.length > 0 ? { attachments: options.attachments } : {}),
        });
        const timeoutPromise = new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error(`${label} connection timed out (host firewall may block outbound SMTP ports 465/587)`)), 10000)
        );
        await Promise.race([mailPromise, timeoutPromise]);
        return { delivered: true, provider: label };
      } catch (err: any) {
        return { delivered: false, provider: label, error: err?.message || String(err) };
      }
    };

    const primary = await sendWith(this.transporter, `SMTP:${config.email.port || 587}`);
    if (primary.delivered) return primary;

    if (this.sslFallbackTransporter) {
      const fallback = await sendWith(this.sslFallbackTransporter, 'SMTP:465');
      if (fallback.delivered) return fallback;
      return {
        delivered: false,
        provider: 'SMTP',
        error: `${primary.error} | SSL:465 fallback: ${fallback.error}`,
      };
    }

    return primary;
  }

  private async dispatchNow(options: EmailOptions): Promise<EmailDeliveryResult> {
    const fromAddress = config.email.from || `Avora Bank <${config.email.user || 'gnbmailsender@gmail.com'}>`;
    const keys = await this.resolveRuntimeEmailKeys();
    const errors: string[] = [];

    // 1. Prefer HTTPS (Port 443) Email Transports first (never blocked on Render Free Tier / Vercel / EC2)
    if (keys.resendApiKey) {
      const r = await this.trySendViaResend(keys.resendApiKey, keys.resendFrom || fromAddress, options);
      if (r.delivered) return r;
      errors.push(`Resend: ${r.error}`);
    }

    if (keys.brevoApiKey) {
      const r = await this.trySendViaBrevo(keys.brevoApiKey, fromAddress, options);
      if (r.delivered) return r;
      errors.push(`Brevo: ${r.error}`);
    }

    if (keys.sendgridApiKey) {
      const r = await this.trySendViaSendGrid(keys.sendgridApiKey, fromAddress, options);
      if (r.delivered) return r;
      errors.push(`SendGrid: ${r.error}`);
    }

    if (keys.webhookUrl) {
      const r = await this.trySendViaWebhook(keys.webhookUrl, keys.webhookSecret, fromAddress, options);
      if (r.delivered) return r;
      errors.push(`Webhook: ${r.error}`);
    }

    const isRenderHost = Boolean(process.env.RENDER === 'true' || process.env.RENDER_SERVICE_ID);

    // 2. On Render (where Free Tier blocks outbound SMTP 465/587), use our own signed Vercel Gmail SMTPS relay FIRST
    if (isRenderHost && config.email.mailRelayUrl && config.email.mailRelaySecret && (!options.attachments || options.attachments.length === 0)) {
      const relayRes = await this.trySendViaAvoraRelay(fromAddress, options);
      if (relayRes.delivered) return relayRes;
      errors.push(`AvoraRelay: ${relayRes.error}`);
    }

    // 3. Direct SMTP (Port 587 -> Port 465 SSL — primary on localhost/VPS/Paid Render)
    const smtpRes = await this.trySendViaSmtp(fromAddress, options);
    if (smtpRes.delivered) return smtpRes;
    errors.push(`SMTP: ${smtpRes.error}`);

    // 4. Fallback to our own signed Vercel Gmail SMTPS relay if direct SMTP failed on non-Render hosts
    if (!isRenderHost && config.email.mailRelayUrl && config.email.mailRelaySecret && (!options.attachments || options.attachments.length === 0)) {
      const relayRes = await this.trySendViaAvoraRelay(fromAddress, options);
      if (relayRes.delivered) return relayRes;
      errors.push(`AvoraRelay: ${relayRes.error}`);
    }

    const combinedErr = errors.join(' || ');
    console.warn(`[NotificationProvider] Email delivery failed to ${options.to}: ${combinedErr}`);
    return { delivered: false, provider: 'NONE', error: combinedErr };
  }

  async sendEmailDetailed(options: EmailOptions): Promise<EmailDeliveryResult> {
    console.log(`[NotificationProvider] Dispatching email to ${options.to} - "${options.subject}"`);

    if (process.env.NODE_ENV === 'test' && process.env.FORCE_SMTP_TEST !== 'true') {
      return { delivered: true, provider: 'TEST_MOCK' };
    }

    const mustAwait = Boolean(options.awaitDelivery || process.env.FORCE_SMTP_TEST === 'true');
    if (mustAwait) {
      return await this.dispatchNow(options);
    }

    // Background dispatch for non-blocking notifications
    setImmediate(() => {
      void this.dispatchNow(options);
    });
    return { delivered: true, provider: 'QUEUED_ASYNC' };
  }

  async sendEmail(options: EmailOptions): Promise<boolean> {
    const res = await this.sendEmailDetailed(options);
    return res.delivered;
  }

  async sendAdminAlert(subject: string, message: string, meta?: Record<string, any>): Promise<boolean> {
    const recipients = this.getAdminRecipients();
    if (recipients.length === 0) return false;
    const toList = recipients.join(', ');

    const html = `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; padding: 20px; color: #1e293b; background: #f8fafc; border-radius: 8px;">
        <h2 style="color: #0f172a; margin-top: 0; border-bottom: 2px solid #e2e8f0; padding-bottom: 12px;">Avora Bank Operations Alert</h2>
        <h3 style="color: #2563eb;">${subject}</h3>
        <p style="font-size: 15px; line-height: 1.6; white-space: pre-line;">${message}</p>
        ${meta ? `<pre style="background: #e2e8f0; padding: 12px; border-radius: 6px; font-size: 12px; overflow-x: auto;">${JSON.stringify(meta, null, 2)}</pre>` : ''}
        <p style="font-size: 12px; color: #64748b; margin-top: 24px;">Sent automatically by Avora Bank Digital Investment Platform.</p>
      </div>
    `;

    return this.sendEmail({
      to: toList,
      subject: `[ADMIN ALERT] ${subject}`,
      html,
      text: `${subject}\n\n${message}`,
    });
  }
}

export const notificationService = new SmtpNotificationProvider();
