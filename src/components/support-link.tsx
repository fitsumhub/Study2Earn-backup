import { SUPPORT_EMAIL } from "@/lib/support-contact";

/** The support address as a mail link, or a plain note while none has been published. */
export function SupportLink({ className }: { className?: string }) {
  return SUPPORT_EMAIL ? (
    <a href={`mailto:${SUPPORT_EMAIL}`} className={className}>
      {SUPPORT_EMAIL}
    </a>
  ) : (
    <span className="font-medium">our support address (not published yet)</span>
  );
}
