import nodemailer, { Transporter } from 'nodemailer';
import fs from 'fs';
import crypto from 'crypto';
import { prisma } from '../config/db';

export interface SendMailOptions {
  to: string;
  subject: string;
  html: string;
  attachments?: Array<{ filename: string; path: string }>;
}

let cachedTransporter: Transporter | null = null;
let cachedConfigKey = '';

function getTransporter(): { transporter: Transporter; from: string } {
  const host = (process.env.SMTP_HOST || '').trim();
  const port = Number(process.env.SMTP_PORT || 465);
  const user = (process.env.SMTP_USER || '').trim();
  const pass = (process.env.SMTP_PASS || '').trim();
  const from = (process.env.SMTP_FROM || user).trim();

  if (!host || !user || !pass) {
    throw new Error('SMTP is not configured. Please set BREVO_API_KEY or SMTP_HOST, SMTP_USER, and SMTP_PASS in .env.');
  }

  const key = `${host}:${port}:${user}:${pass}`;
  if (!cachedTransporter || cachedConfigKey !== key) {
    cachedTransporter = nodemailer.createTransport({
      host,
      port,
      secure: port === 465,
      auth: { user, pass },
    });
    cachedConfigKey = key;
  }

  return { transporter: cachedTransporter, from };
}

function parseSender(rawFrom: string): { name: string; email: string } {
  const trimmed = rawFrom.trim();
  const match = trimmed.match(/^(.*)<([^>]+)>$/);
  if (match) {
    return {
      name: match[1].trim().replace(/^"|"$/g, '') || 'Horizex Real Estate',
      email: match[2].trim(),
    };
  }
  return {
    name: 'Horizex Real Estate',
    email: trimmed,
  };
}

async function sendViaBrevoApi(
  apiKey: string,
  fromRaw: string,
  options: SendMailOptions
): Promise<{ messageId: string }> {
  const sender = parseSender(fromRaw);
  const payload: Record<string, any> = {
    sender,
    to: [{ email: options.to }],
    subject: options.subject,
    htmlContent: options.html,
  };

  if (options.attachments && options.attachments.length > 0) {
    const resolvedAttachments: Array<{ name: string; content?: string; url?: string }> = [];
    for (const att of options.attachments) {
      // Files stored on this server: a missing file fails the send instead of going out without it
      if (att.path && !att.path.startsWith('http')) {
        const content = await fs.promises.readFile(att.path).catch(() => {
          throw new Error(`Attachment file not found: ${att.filename}`);
        });
        resolvedAttachments.push({ name: att.filename || 'attachment', content: content.toString('base64') });
        continue;
      }
      try {
        if (att.path && att.path.startsWith('http')) {
          const resp = await fetch(att.path);
          if (resp.ok) {
            const buf = Buffer.from(await resp.arrayBuffer());
            resolvedAttachments.push({
              name: att.filename || 'attachment',
              content: buf.toString('base64'),
            });
          }
        }
      } catch {
        // skip unreachable attachment
      }
    }
    if (resolvedAttachments.length > 0) {
      payload.attachment = resolvedAttachments;
    }
  }

  const res = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: {
      'api-key': apiKey,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify(payload),
  });

  const data: any = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.message || `Brevo API failed (${res.status})`);
  }

  return { messageId: data?.messageId || `brevo-${Date.now()}` };
}

export async function sendMail(options: SendMailOptions): Promise<{ messageId: string }> {
  const brevoKey = (process.env.BREVO_API_KEY || '').trim();
  const fromEmail = (process.env.SMTP_FROM || process.env.SMTP_USER || '').trim();

  if (brevoKey && fromEmail) {
    return sendViaBrevoApi(brevoKey, fromEmail, options);
  }

  const { transporter, from } = getTransporter();
  const info = await transporter.sendMail({
    from: from.includes('<') ? from : `Horizex Real Estate <${from}>`,
    to: options.to,
    subject: options.subject,
    html: options.html,
    ...(options.attachments && options.attachments.length > 0 ? { attachments: options.attachments } : {}),
  });
  return { messageId: info.messageId };
}

export interface PortalInviteOptions {
  recipientId: string;
  recipientType: 'TENANT' | 'OWNER';
  email: string;
  firstName?: string | null;
  lastName?: string | null;
  password?: string;
  companyId?: string | null;
}

/**
 * Sends a portal invitation email via Brevo and records an EmailLog entry.
 */
export async function sendPortalInviteEmail(
  options: PortalInviteOptions
): Promise<{ success: boolean; error: string | null }> {
  const portalName = options.recipientType === 'OWNER' ? 'Horizex Owner Portal' : 'Horizex Resident Portal';
  const portalUrl = `${(process.env.CORS_ORIGIN || 'http://localhost:5173').split(',')[0].trim().replace(/\/$/, '')}/login`;
  const subject = `Welcome to Horizex - ${options.recipientType === 'OWNER' ? 'Owner' : 'Resident'} Portal Invitation`;
  const greetingName = options.firstName || (options.recipientType === 'OWNER' ? 'Owner' : 'Resident');
  const fullName = `${options.firstName || ''} ${options.lastName || ''}`.trim() || greetingName;
  const trimmedPassword = (options.password || '').trim();

  const passwordHtml = trimmedPassword
    ? `<p><b>Password:</b> ${trimmedPassword}</p><p style="font-size:12px;color:#64748b;">For security, please change your password after logging in.</p>`
    : '';

  const html = `
    <p>Dear ${greetingName},</p>
    <p>You have been invited to connect with the <b>${portalName}</b>.</p>
    <p><b>Portal Link:</b> <a href="${portalUrl}">${portalUrl}</a></p>
    <p><b>Email:</b> ${options.email}</p>
    ${passwordHtml}
  `.trim();

  const logId = `elog-${crypto.randomUUID().slice(0, 8)}`;
  let status: 'SENT' | 'FAILED' = 'SENT';
  let error: string | null = null;

  try {
    await sendMail({ to: options.email, subject, html });
  } catch (e: any) {
    status = 'FAILED';
    error = e?.message || 'Failed to send email';
  }

  try {
    await prisma.$executeRawUnsafe(
      `
        INSERT INTO "EmailLog" (
          "id", "subject", "body", "recipient", "recipientName", "recipientUserId",
          "recipientType", "status", "hasAttachments", "attachmentNames",
          "companyId", "sentAt", "createdAt"
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, FALSE, '[]'::jsonb, $9, NOW(), NOW())
      `,
      logId,
      subject,
      html,
      options.email,
      fullName,
      options.recipientId,
      options.recipientType,
      status,
      options.companyId || null
    );
  } catch (logErr) {
    console.error('Error logging portal invite email:', logErr);
  }

  return { success: status === 'SENT', error };
}
