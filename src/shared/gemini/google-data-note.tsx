/** Where Google's terms for the Gemini API live. */
export const GOOGLE_TERMS_URL = "https://ai.google.dev/gemini-api/terms";

/**
 * The one sentence about free-tier data use, the same wherever it appears (the key form, the AI key page and the
 * privacy notice). Checked against Google's Gemini API Additional Terms: on unpaid use Google may use what is sent to
 * improve its products, and reviewers may read it with account details removed; paid use is treated differently.
 */
export function GoogleDataNote({ className }: { className?: string }) {
  return (
    <span className={className}>
      On Google&apos;s free tier, Google may use what you send (questions, grades, PDFs) to improve its products, and
      reviewers may read it with your account details removed. Paid keys are treated differently. Read{" "}
      <a
        href={GOOGLE_TERMS_URL}
        target="_blank"
        rel="noopener noreferrer"
        className="font-medium underline underline-offset-4"
      >
        Google&apos;s Gemini API terms
      </a>
      .
    </span>
  );
}
