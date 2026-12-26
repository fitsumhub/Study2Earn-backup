/**
 * Outbound email. Pluggable and honest: with RESEND_API_KEY set it sends through Resend's HTTP
 * API; with nothing configured it logs the message to the server console and reports that it was
 * NOT delivered, so the UI never claims an email went out when it didn't.
 */
import { env, isProd } from "../env.server";

export type MailResult = { delivered: boolean; provider: "resend" | "console" };

export const mailConfigured = () => !!env("RESEND_API_KEY");

const escapeHtml = (s: string) =>
  s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

function wrapBrandedEmail(opts: {
  preheader: string;
  heading: string;
  bodyHtml: string;
  footerNote: string;
}): string {
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${escapeHtml(opts.heading)}</title>
  </head>
  <body style="margin:0;padding:0;background:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0f172a;">
    <span style="display:none;max-height:0;overflow:hidden;opacity:0;">${escapeHtml(opts.preheader)}</span>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="padding:32px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border:1px solid #e2e8f0;border-radius:16px;overflow:hidden;box-shadow:0 4px 16px rgba(15,23,42,0.06);">
            <tr>
              <td style="background:linear-gradient(135deg,#0c162b,#1d4ed8);padding:22px 28px;color:#ffffff;">
                <table role="presentation" cellpadding="0" cellspacing="0">
                  <tr>
                    <td style="width:36px;height:36px;border-radius:10px;background:#0ea5e9;text-align:center;vertical-align:middle;font-family:Georgia,serif;font-weight:700;font-size:18px;color:#ffffff;">S</td>
                    <td style="padding-left:12px;">
                      <div style="font-family:Georgia,serif;font-size:18px;font-weight:700;letter-spacing:-0.01em;">Study2Earn</div>
                      <div style="font-size:11px;color:#bae6fd;letter-spacing:0.06em;text-transform:uppercase;">Account Security</div>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>
            <tr>
              <td style="padding:28px;">
                <h1 style="margin:0 0 12px;font-family:Georgia,serif;font-size:22px;line-height:1.25;color:#0f172a;">${escapeHtml(opts.heading)}</h1>
                ${opts.bodyHtml}
              </td>
            </tr>
            <tr>
              <td style="padding:18px 28px;background:#f8fafc;border-top:1px solid #e2e8f0;font-size:12px;line-height:1.5;color:#64748b;">
                ${opts.footerNote}
                <div style="margin-top:8px;color:#94a3b8;">© ${new Date().getFullYear()} Study2Earn Ethiopia</div>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

export function buildResetPasswordEmail(opts: { name: string; link: string }) {
  const safeName = escapeHtml(opts.name);
  const safeLink = escapeHtml(opts.link);
  const text = [
    `Hi ${opts.name},`,
    "",
    "We received a request to reset your Study2Earn password.",
    "Use this one-time link within 1 hour to choose a new password:",
    opts.link,
    "",
    "If you didn't request a password reset, you can safely ignore this email — your password stays the same.",
  ].join("\n");

  const html = wrapBrandedEmail({
    preheader: "Use this one-time link within 1 hour to reset your Study2Earn password.",
    heading: "Reset your password",
    bodyHtml: `
      <p style="margin:0 0 14px;font-size:14px;line-height:1.6;color:#334155;">Hi <strong>${safeName}</strong>,</p>
      <p style="margin:0 0 22px;font-size:14px;line-height:1.6;color:#334155;">We received a request to reset the password for your Study2Earn account. Click the button below within <strong>1 hour</strong> to choose a new password.</p>
      <table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 22px;">
        <tr>
          <td style="border-radius:10px;background:#0284c7;">
            <a href="${safeLink}" style="display:inline-block;padding:12px 24px;font-size:14px;font-weight:700;color:#ffffff;text-decoration:none;border-radius:10px;">Choose a new password →</a>
          </td>
        </tr>
      </table>
      <p style="margin:0 0 8px;font-size:12px;color:#64748b;">Or copy and paste this link into your browser:</p>
      <p style="margin:0;padding:10px 12px;background:#f1f5f9;border-radius:8px;font-family:monospace;font-size:12px;color:#0f172a;word-break:break-all;">${safeLink}</p>
    `,
    footerNote:
      "This link expires in 1 hour and can only be used once. If you didn&apos;t ask for this reset, you can ignore this email — your password will not change.",
  });

  return { subject: "Reset your Study2Earn password", text, html };
}

export function buildPasswordChangedEmail(opts: { name: string; siteBase: string }) {
  const safeName = escapeHtml(opts.name);
  const supportUrl = `${opts.siteBase.replace(/\/$/, "")}/contact?topic=support`;
  const safeSupport = escapeHtml(supportUrl);
  const text = [
    `Hi ${opts.name},`,
    "",
    "Your Study2Earn password was just changed, and all previous sessions have been signed out.",
    "",
    `If you didn't make this change, contact us immediately: ${supportUrl}`,
  ].join("\n");

  const html = wrapBrandedEmail({
    preheader: "Your Study2Earn password was just changed.",
    heading: "Your password was changed",
    bodyHtml: `
      <p style="margin:0 0 14px;font-size:14px;line-height:1.6;color:#334155;">Hi <strong>${safeName}</strong>,</p>
      <p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:#334155;">Your Study2Earn account password was successfully updated. For your security, every active session on other devices has been signed out.</p>
      <div style="padding:12px 14px;border-radius:10px;background:#fef3c7;border:1px solid #fde68a;font-size:13px;line-height:1.5;color:#92400e;">
        <strong>Wasn&apos;t you?</strong> Contact our team immediately via <a href="${safeSupport}" style="color:#b45309;font-weight:700;">Study2Earn Support</a>.
      </div>
    `,
    footerNote: "You&apos;re receiving this security alert because your account password changed.",
  });

  return { subject: "Your Study2Earn password was changed", text, html };
}

export async function sendMail(msg: {
  to: string;
  subject: string;
  text: string;
  html?: string;
}): Promise<MailResult> {
  const key = env("RESEND_API_KEY");
  const from = env("MAIL_FROM") ?? "Study2Earn <no-reply@study2earn.et>";
  if (key) {
    try {
      const payload: Record<string, unknown> = {
        from,
        to: [msg.to],
        subject: msg.subject,
        text: msg.text,
      };
      if (msg.html) payload.html = msg.html;
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (res.ok) return { delivered: true, provider: "resend" };
      console.error(
        "[mail] Resend rejected the message:",
        res.status,
        (await res.text()).slice(0, 200),
      );
    } catch (e) {
      console.error("[mail] Resend request failed:", (e as Error).message);
    }
    return { delivered: false, provider: "resend" };
  }
  if (!isProd()) {
    console.log(
      `\n[mail:console] to=${msg.to}\n  subject: ${msg.subject}\n  ${msg.text.replace(/\n/g, "\n  ")}\n`,
    );
  } else {
    console.warn(
      `[mail] No mail provider configured (set RESEND_API_KEY); not sent: "${msg.subject}"`,
    );
  }
  return { delivered: false, provider: "console" };
}
