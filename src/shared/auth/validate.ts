/** What a sign-up may contain. Pure, so the rules are tested apart from the form. */

export const USERNAME_MIN = 3;
export const USERNAME_MAX = 32;
export const NAME_MAX = 40;
export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 128;

const USERNAME = /^[A-Za-z0-9_.-]+$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export type NameField = "firstName" | "lastName";
export type SignUpField = NameField | "username" | "email" | "password" | "confirm" | "invite";

export interface SignUpInput {
  firstName: string;
  lastName: string;
  username: string;
  email: string;
  password: string;
  confirm: string;
}

export type SignUpCheck =
  | { ok: true; value: { firstName: string; lastName: string; username: string; email: string; password: string } }
  | { ok: false; errors: Partial<Record<SignUpField, string>> };

/** First and last name: required, trimmed, one line. Used at sign-up and when editing the name later. */
export function validateName(
  firstName: string,
  lastName: string,
):
  | { ok: true; value: { firstName: string; lastName: string } }
  | { ok: false; errors: Partial<Record<NameField, string>> } {
  const first = firstName.replace(/\s+/g, " ").trim();
  const last = lastName.replace(/\s+/g, " ").trim();
  const errors: Partial<Record<NameField, string>> = {};
  if (!first) errors.firstName = "Enter your first name.";
  else if (first.length > NAME_MAX) errors.firstName = `Use at most ${NAME_MAX} characters.`;
  if (!last) errors.lastName = "Enter your last name.";
  else if (last.length > NAME_MAX) errors.lastName = `Use at most ${NAME_MAX} characters.`;
  return Object.keys(errors).length > 0
    ? { ok: false, errors }
    : { ok: true, value: { firstName: first, lastName: last } };
}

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
  const name = validateName(input.firstName, input.lastName);
  if (!name.ok) Object.assign(errors, name.errors);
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
    : {
        ok: true,
        value: {
          firstName: name.ok ? name.value.firstName : "",
          lastName: name.ok ? name.value.lastName : "",
          username,
          email,
          password: input.password,
        },
      };
}

export type EmailSignUpCheck =
  | { ok: true; value: { email: string; password: string } }
  | { ok: false; errors: Partial<Record<SignUpField, string>> };

/** The sign-up form: just an email and a password. The name is asked for in the quick setup. */
export function validateEmailSignUp(input: { email: string; password: string }): EmailSignUpCheck {
  const errors: Partial<Record<SignUpField, string>> = {};
  const email = input.email.trim();
  if (email.length > 254 || !EMAIL.test(email)) errors.email = "Enter a valid email address.";
  if (input.password.length < PASSWORD_MIN) errors.password = `Use at least ${PASSWORD_MIN} characters.`;
  else if (input.password.length > PASSWORD_MAX) errors.password = `Use at most ${PASSWORD_MAX} characters.`;
  else if (input.password.trim().toLowerCase() === email.toLowerCase())
    errors.password = "Your password can't be your email.";
  return Object.keys(errors).length > 0
    ? { ok: false, errors }
    : { ok: true, value: { email, password: input.password } };
}

/**
 * A username made from an email address ("alex.rivera@babson.edu" → "alex.rivera"), for accounts that sign up with
 * an email only. Always valid: allowed characters, at least USERNAME_MIN long and room left for a number on the end.
 */
export function usernameFromEmail(email: string): string {
  const local = email.trim().split("@")[0] ?? "";
  let base = local
    .replace(/[^A-Za-z0-9_.-]+/g, "")
    .replace(/^[.-]+|[.-]+$/g, "")
    .toLowerCase();
  base = base.slice(0, USERNAME_MAX - 4);
  while (base.length < USERNAME_MIN) base += "0";
  return base;
}
