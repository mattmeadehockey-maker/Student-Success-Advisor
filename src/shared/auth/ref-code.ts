/**
 * A campus "ref" code: a plain word on a link (/welcome?ref=finclub) that says which channel a visit came from.
 * It is remembered in a short cookie until sign-up and stored with the account, so the owner can see which channels
 * bring students. It names a channel, never a person. No Next imports (the proxy and the tests use it).
 */

export const REF_COOKIE = "ssa_ref";
export const REF_COOKIE_MAX_AGE_S = 30 * 24 * 60 * 60;
export const MAX_REF_LENGTH = 32;

/** The code in a link or cookie, lower-cased; null unless it is 1 to 32 of a-z, 0-9, "-" and "_". */
export function parseRef(input: string | null | undefined): string | null {
  const code = (input ?? "").trim().toLowerCase();
  return /^[a-z0-9_-]{1,32}$/.test(code) ? code : null;
}
