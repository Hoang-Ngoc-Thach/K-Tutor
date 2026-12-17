import { adminNotificationEmail, escapeHtml, verificationEmail } from './mail-templates';

describe('mail templates', () => {
  it('escapes HTML special characters', () => {
    expect(escapeHtml(`<a href="x">&'</a>`)).toBe(
      '&lt;a href=&quot;x&quot;&gt;&amp;&#39;&lt;/a&gt;',
    );
  });

  describe('verificationEmail', () => {
    const mail = verificationEmail({
      link: 'http://localhost:5173/verify-email?token=abc',
      ttlHours: 24,
    });

    it('puts the link and the expiry in both versions', () => {
      expect(mail.text).toContain('verify-email?token=abc');
      expect(mail.html).toContain(
        'href="http://localhost:5173/verify-email?token=abc"',
      );
      expect(mail.text).toContain('24 giờ');
    });
  });

  describe('adminNotificationEmail', () => {
    it('renders notification content and escapes HTML', () => {
      const mail = adminNotificationEmail({ title: '<script>x</script>', body: 'Học <b>ngay</b>' });
      expect(mail.subject).toContain('<script>x</script>');
      expect(mail.text).toContain('Học <b>ngay</b>');
      expect(mail.html).not.toContain('<script>');
      expect(mail.html).toContain('&lt;script&gt;');
      expect(mail.html).toContain('Học &lt;b&gt;ngay&lt;/b&gt;');
    });
  });
});
