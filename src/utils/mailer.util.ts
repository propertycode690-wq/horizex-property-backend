import fs from 'fs';
import crypto from 'crypto';
import { prisma } from '../config/db';

export interface SendMailOptions {
  to: string;
  subject: string;
  html: string;
  attachments?: Array<{ filename: string; path: string }>;
}

const BREVO_API_URL = 'https://api.brevo.com/v3/smtp/email';

function parseSender(rawFrom: string): { name: string; email: string } {
  const match = rawFrom.match(/^(?:"?([^"<]*)"?\s*)?<([^>]+)>$/);
  if (match) {
    return {
      name: (match[1] || '').trim() || 'Horizex Real Estate',
      email: match[2].trim(),
    };
  }
  return {
    name: 'Horizex Real Estate',
    email: rawFrom.trim(),
  };
}

export async function sendMail(options: SendMailOptions): Promise<{ messageId: string }> {
  const apiKey = (process.env.BREVO_API_KEY || '').trim();
  if (!apiKey || apiKey === 'PASTE_YOUR_BREVO_API_KEY_HERE') {
    throw new Error('Brevo is not configured. Please set BREVO_API_KEY in .env.');
  }

  const rawFrom = (process.env.BREVO_SENDER_EMAIL || process.env.SMTP_FROM || '').trim();
  if (!rawFrom) {
    throw new Error('Brevo sender email is not configured. Please set SMTP_FROM in .env.');
  }

  const sender = parseSender(rawFrom);

  const payload: Record<string, unknown> = {
    sender,
    to: [{ email: options.to }],
    subject: options.subject,
    htmlContent: options.html,
  };

  if (options.attachments && options.attachments.length > 0) {
    payload.attachment = await Promise.all(
      options.attachments.map(async (att) => {
        if (/^https?:\/\//i.test(att.path)) {
          return { name: att.filename, url: att.path };
        }
        const content = (await fs.promises.readFile(att.path)).toString('base64');
        return { name: att.filename, content };
      })
    );
  }

  const response = await fetch(BREVO_API_URL, {
    method: 'POST',
    headers: {
      accept: 'application/json',
      'api-key': apiKey,
      'content-type': 'application/json',
    },
    body: JSON.stringify(payload),
  });

  const data = (await response.json().catch(() => ({}))) as { messageId?: string; message?: string; code?: string };

  if (!response.ok) {
    throw new Error(`Brevo API error (${response.status}): ${data.message || data.code || response.statusText}`);
  }

  return { messageId: data.messageId || '' };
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
