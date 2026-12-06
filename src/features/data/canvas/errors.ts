/**
 * Owns the Canvas error type. Its messages are safe to show and store: they never include the token or a request
 * URL. Kept apart from the client so the address checks in ./outbound.ts can throw it without importing the client
 * (which imports them), which used to be a circular import.
 */

export class CanvasError extends Error {
  constructor(
    message: string,
    readonly status: number | null = null,
  ) {
    super(message);
    this.name = "CanvasError";
  }
}
