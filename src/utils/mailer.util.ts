import fs from 'fs';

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
