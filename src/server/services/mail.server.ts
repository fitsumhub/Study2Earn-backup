/**
 * Outbound email. Pluggable and honest: with RESEND_API_KEY set it sends through Resend's HTTP
 * API; with nothing configured it logs the message to the server console and reports that it was
 * NOT delivered, so the UI never claims an email went out when it didn't.
 */
import { env, isProd } from "../env.server";

export type MailResult = { delivered: boolean; provider: "resend" | "console" };

export async function sendMail(msg: {
  to: string;
  subject: string;
  text: string;
}): Promise<MailResult> {
  const key = env("RESEND_API_KEY");
  const from = env("MAIL_FROM") ?? "Study2Earn <no-reply@study2earn.et>";
  if (key) {
    try {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body: JSON.stringify({ from, to: [msg.to], subject: msg.subject, text: msg.text }),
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
