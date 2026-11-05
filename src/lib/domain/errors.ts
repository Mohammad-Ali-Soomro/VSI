export type ErrorCode =
  | "POLICY_DENIED"
  | "SOP_INPUT"
  | "SOP_RETRY"
  | "SOP_STORAGE_SETUP"
  | "BLUEPRINT_SETUP"
  | "BLUEPRINT_BUDGET"
  | "BLUEPRINT_RETRY"
  | "SENSITIVE_INPUT"
  | "AI_SETUP"
  | "RATE_LIMIT"
  | "UNAUTHENTICATED"
  | "NOT_FOUND"
  | "FORBIDDEN"
  | "INVALID_INPUT"
  | "CONFLICT"
  | "UNAVAILABLE"
  | "INTERNAL";
const definitions: Record<ErrorCode, { status: number; message: string }> = {
  POLICY_DENIED: {
    status: 403,
    message:
      "Policy denied this action. Review the recorded reason in Approvals; no external effect occurred.",
  },
  SOP_INPUT: {
    status: 400,
    message:
      "Use a UTF-8 TXT, text-based PDF or DOCX up to 2 MB and 50,000 extracted characters. Scans, encrypted PDFs, macros and externally linked documents are unsupported. Remove credentials and try a shorter plain-text SOP.",
  },
  SOP_RETRY: {
    status: 503,
    message:
      "The SOP proposal could not be completed. Saved sources and existing workflows are safe. Reload to inspect sources, then submit again within the intake budget.",
  },
  SOP_STORAGE_SETUP: {
    status: 503,
    message:
      "Private original storage is not configured. Add the server-only Supabase secret and restart, or paste text without uploading an original.",
  },
  BLUEPRINT_SETUP: {
    status: 503,
    message:
      "Enable MOCK_AI for the scripted demo, or configure the selected AI provider, blueprint model and server API key.",
  },
  BLUEPRINT_BUDGET: {
    status: 429,
    message:
      "Blueprint budget reached. At most three generations per user/business per hour and ten per business per day are allowed. Large inputs also require an operator to review the token budget.",
  },
  BLUEPRINT_RETRY: {
    status: 503,
    message:
      "The proposal could not be completed or is still processing. Existing versions are safe. Reload to check; if no new version appears, generate again within the request budget.",
  },
  SENSITIVE_INPUT: {
    status: 400,
    message:
      "Remove credentials or secret values. Describe the system and access process instead.",
  },
  AI_SETUP: {
    status: 503,
    message:
      "Discovery AI is not configured. Enable MOCK_AI for a scripted preview, or configure the server model and key.",
  },
  RATE_LIMIT: {
    status: 429,
    message:
      "The turn, retry or rate budget was reached. Wait a minute for rate limits, or ask the operator to review session limits.",
  },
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
  constructor(
    readonly code: ErrorCode,
    readonly details?: string[],
  ) {
    super(definitions[code].message);
  }
}
export function publicError(error: unknown) {
  const code = error instanceof AppError ? error.code : "INTERNAL";
  return {
    code,
    ...definitions[code],
    details: error instanceof AppError ? error.details : undefined,
  };
}
export type FormState = {
  status: "idle" | "error" | "success";
  message: string;
};
export const initialFormState: FormState = { status: "idle", message: "" };
