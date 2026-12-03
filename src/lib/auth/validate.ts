/** What a sign-up may contain. Pure, so the rules are tested apart from the form. */

export const USERNAME_MIN = 3;
export const USERNAME_MAX = 32;
export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 128;

const USERNAME = /^[A-Za-z0-9_.-]+$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export type SignUpField = "username" | "email" | "password" | "confirm" | "invite";

export interface SignUpInput {
  username: string;
  email: string;
  password: string;
  confirm: string;
}

export type SignUpCheck =
  | { ok: true; value: { username: string; email: string; password: string } }
  | { ok: false; errors: Partial<Record<SignUpField, string>> };

/** A new password for an existing account: same rules as sign-up. Returns a message, or null when fine. */
export function checkNewPassword(password: string, confirm: string, username: string): string | null {
  if (password.length < PASSWORD_MIN) return `Use at least ${PASSWORD_MIN} characters.`;
  if (password.length > PASSWORD_MAX) return `Use at most ${PASSWORD_MAX} characters.`;
  if (password.toLowerCase() === username.toLowerCase()) return "Your password can't be your username.";
  if (confirm !== password) return "The passwords don't match.";
  return null;
}

export function validateSignUp(input: SignUpInput): SignUpCheck {
  const errors: Partial<Record<SignUpField, string>> = {};
  const username = input.username.trim();
  const email = input.email.trim();

  if (username.length < USERNAME_MIN || username.length > USERNAME_MAX)
    errors.username = `Use ${USERNAME_MIN} to ${USERNAME_MAX} characters.`;
  else if (!USERNAME.test(username)) errors.username = "Letters, numbers, dots, dashes and underscores only.";

  if (email.length > 254 || !EMAIL.test(email)) errors.email = "Enter a valid email address.";

  if (input.password.length < PASSWORD_MIN) errors.password = `Use at least ${PASSWORD_MIN} characters.`;
  else if (input.password.length > PASSWORD_MAX) errors.password = `Use at most ${PASSWORD_MAX} characters.`;
  else if (input.password.toLowerCase() === username.toLowerCase())
    errors.password = "Your password can't be your username.";

  if (!errors.password && input.confirm !== input.password) errors.confirm = "The passwords don't match.";

  return Object.keys(errors).length > 0
    ? { ok: false, errors }
    : { ok: true, value: { username, email, password: input.password } };
}
