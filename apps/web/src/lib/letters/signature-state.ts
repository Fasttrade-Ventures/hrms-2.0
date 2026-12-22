/** Shared state for the letter signing forms (portal and emailed link). */
export type LetterSignState =
  { status: "idle" } | { status: "signed"; signedAt: string } | { status: "error"; error: string };

export const LETTER_SIGN_INITIAL: LetterSignState = { status: "idle" };

export function letterSignFormatError(error: unknown, fallback: string): string {
  if (error && typeof error === "object" && "issues" in error) {
    const issues = (error as { issues: Array<{ message: string }> }).issues;
    if (issues[0]?.message) return issues[0].message;
  }
  return error instanceof Error && error.message ? error.message : fallback;
}
