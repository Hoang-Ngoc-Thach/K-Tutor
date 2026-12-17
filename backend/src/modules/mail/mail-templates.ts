// Email content (Vietnamese). Each builder returns a plain-text and an HTML
// version; every dynamic value placed in HTML is escaped.

export interface MailContent {
  subject: string;
  text: string;
  html: string;
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// Minimal layout shared by all emails: a card with one call-to-action button.
function layout(options: {
  heading: string;
  paragraphs: string[]; // plain text, escaped here
  buttonLabel: string;
  buttonUrl: string;
  footer: string; // already-safe HTML
}): string {
  const paragraphs = options.paragraphs
    .map(
      (paragraph) =>
        `<p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#374151;">${escapeHtml(paragraph)}</p>`,
    )
    .join('');

  return `<!doctype html>
<html lang="vi">
  <body style="margin:0;padding:24px;background:#f3f4f6;font-family:Arial,Helvetica,sans-serif;">
    <div style="max-width:520px;margin:0 auto;background:#ffffff;border-radius:16px;padding:32px;">
      <p style="margin:0 0 20px;font-size:18px;font-weight:bold;color:#047857;">K-Tutor</p>
      <h1 style="margin:0 0 16px;font-size:20px;color:#111827;">${escapeHtml(options.heading)}</h1>
      ${paragraphs}
      <p style="margin:24px 0;">
        <a href="${escapeHtml(options.buttonUrl)}" style="display:inline-block;background:#047857;color:#ffffff;text-decoration:none;font-weight:bold;font-size:15px;padding:12px 24px;border-radius:10px;">${escapeHtml(options.buttonLabel)}</a>
      </p>
      <p style="margin:0 0 6px;font-size:12px;color:#6b7280;">Nếu nút không bấm được, hãy sao chép liên kết này vào trình duyệt:</p>
      <p style="margin:0 0 20px;font-size:12px;color:#6b7280;word-break:break-all;">${escapeHtml(options.buttonUrl)}</p>
      <p style="margin:0;font-size:12px;line-height:1.5;color:#9ca3af;">${options.footer}</p>
    </div>
  </body>
</html>`;
}

export function verificationEmail(input: {
  link: string;
  ttlHours: number;
}): MailContent {
  const intro =
    'Cảm ơn bạn đã đăng ký K-Tutor. Bấm nút bên dưới để xác nhận địa chỉ email và bắt đầu học.';
  const expiry = `Liên kết có hiệu lực trong ${input.ttlHours} giờ và chỉ dùng được một lần.`;
  const ignore = 'Nếu bạn không đăng ký tài khoản này, hãy bỏ qua email này.';

  return {
    subject: 'Xác nhận email đăng ký K-Tutor',
    text: ['Chào bạn,', '', intro, input.link, '', expiry, ignore].join('\n'),
    html: layout({
      heading: 'Xác nhận email của bạn',
      paragraphs: [intro, expiry],
      buttonLabel: 'Xác nhận email',
      buttonUrl: input.link,
      footer: escapeHtml(ignore),
    }),
  };
}

export function adminNotificationEmail(input: { title: string; body: string }): MailContent {
  return {
    subject: `K-Tutor: ${input.title}`,
    text: `${input.title}\n\n${input.body}`,
    html: `<!doctype html><html lang="vi"><body style="margin:0;padding:24px;background:#f3f4f6;font-family:Arial,Helvetica,sans-serif;"><div style="max-width:520px;margin:0 auto;background:#fff;border-radius:16px;padding:32px;"><p style="margin:0 0 20px;font-size:18px;font-weight:bold;color:#047857;">K-Tutor</p><h1 style="margin:0 0 16px;font-size:20px;color:#111827;">${escapeHtml(input.title)}</h1><p style="margin:0;font-size:15px;line-height:1.6;color:#374151;white-space:pre-wrap;">${escapeHtml(input.body)}</p></div></body></html>`,
  };
}
