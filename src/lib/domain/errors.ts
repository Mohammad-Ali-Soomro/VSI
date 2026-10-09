export type ErrorCode =
  | "UNAUTHENTICATED"
  | "NOT_FOUND"
  | "FORBIDDEN"
  | "INVALID_INPUT"
  | "CONFLICT"
  | "UNAVAILABLE"
  | "INTERNAL";
const definitions: Record<ErrorCode, { status: number; message: string }> = {
  UNAUTHENTICATED: { status: 401, message: "Sign in to continue." },
  NOT_FOUND: {
    status: 404,
    message: "Business unavailable or access not permitted.",
  },
  FORBIDDEN: { status: 403, message: "This action is not permitted." },
  INVALID_INPUT: {
    status: 400,
    message: "Check the submitted fields and try again.",
  },
  CONFLICT: {
    status: 409,
    message: "This business changed. Reload before trying again.",
  },
  UNAVAILABLE: {
    status: 503,
    message:
      "The service is unavailable. Check configuration or try again later.",
  },
  INTERNAL: {
    status: 500,
    message: "The request could not be completed. Try again.",
  },
};
export class AppError extends Error {
  constructor(readonly code: ErrorCode) {
    super(definitions[code].message);
  }
}
export function publicError(error: unknown) {
  const code = error instanceof AppError ? error.code : "INTERNAL";
  return { code, ...definitions[code] };
}
export type FormState = {
  status: "idle" | "error" | "success";
  message: string;
};
export const initialFormState: FormState = { status: "idle", message: "" };
