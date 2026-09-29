// Application errors. Each carries a stable `code` (safe to show / translate) and an HTTP status.
// Internal details stay in `cause` and in logs — never in responses.

export type ErrorCode =
  | "validation"
  | "unauthenticated"
  | "forbidden"
  | "not_found"
  | "conflict"
  | "rate_limited"
  | "invalid_credentials"
  | "internal";

export class AppError extends Error {
  constructor(
    readonly code: ErrorCode,
    readonly status: number,
    message: string,
    readonly details?: unknown,
    options?: { cause?: unknown },
  ) {
    super(message, options);
    this.name = new.target.name;
  }
}

export class ValidationError extends AppError {
  constructor(message = "Invalid input", details?: unknown) {
    super("validation", 400, message, details);
  }
}
export class UnauthenticatedError extends AppError {
  constructor(message = "Authentication required") {
    super("unauthenticated", 401, message);
  }
}
export class ForbiddenError extends AppError {
  constructor(message = "Not allowed") {
    super("forbidden", 403, message);
  }
}
export class NotFoundError extends AppError {
  constructor(message = "Not found") {
    super("not_found", 404, message);
  }
}
export class ConflictError extends AppError {
  constructor(message = "Changed by someone else — reload and try again") {
    super("conflict", 409, message);
  }
}
export class RateLimitedError extends AppError {
  constructor(message = "Too many attempts — wait and try again") {
    super("rate_limited", 429, message);
  }
}
export class InvalidCredentialsError extends AppError {
  constructor() {
    // One generic message for unknown user, wrong password and inactive user.
    super("invalid_credentials", 401, "Invalid email or password");
  }
}

export function isAppError(e: unknown): e is AppError {
  return e instanceof AppError;
}

/** Shape returned to clients (route handlers, server actions). */
export type PublicError = { code: ErrorCode; message: string; details?: unknown };

export function toPublicError(e: unknown): PublicError {
  if (isAppError(e)) {
    return {
      code: e.code,
      message: e.message,
      ...(e.code === "validation" ? { details: e.details } : {}),
    };
  }
  return { code: "internal", message: "Unexpected error" };
}
