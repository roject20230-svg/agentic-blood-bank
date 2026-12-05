/**
 * The frontend side of the API's standard error format:
 *   {"error": {"code": "not_found", "message": "...", "details": {...}}}
 * Components switch on `code` (stable) and show translated text, never `message`.
 */

/** Shape of the error body returned by the Django API. */
export interface ApiErrorBody {
  error: {
    code: string;
    message: string;
    details: Record<string, unknown>;
  };
}

/** An error returned by (or while reaching) the API. */
export class ApiError extends Error {
  /** HTTP status, or 0 when the server could not be reached. */
  readonly status: number;
  /** Machine-readable code, e.g. "invalid_credentials", "validation_error", "network_error". */
  readonly code: string;
  /** Extra data such as `fields` (per-field validation messages). */
  readonly details: Record<string, unknown>;

  constructor(status: number, code: string, message: string, details: Record<string, unknown> = {}) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }

  /** Per-field messages from a validation error, e.g. `{ email: ["Enter a valid email."] }`. */
  get fieldErrors(): Record<string, string[]> {
    const fields = this.details.fields;
    return isRecord(fields) ? (fields as Record<string, string[]>) : {};
  }

  /** True for 4xx: the request itself was wrong, retrying will not help. */
  get isClientError(): boolean {
    return this.status >= 400 && this.status < 500;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Type guard for the standard error body. */
export function isApiErrorBody(value: unknown): value is ApiErrorBody {
  return isRecord(value) && isRecord(value.error) && typeof value.error.code === "string";
}

/**
 * Build an ApiError from a failed fetch Response.
 * @param res - the non-OK response.
 * @returns an ApiError carrying the server's code/details, or a generic one.
 */
export async function toApiError(res: Response): Promise<ApiError> {
  const body: unknown = await res.json().catch(() => null);
  if (isApiErrorBody(body)) {
    return new ApiError(res.status, body.error.code, body.error.message, body.error.details);
  }
  return new ApiError(res.status, `http_${res.status}`, res.statusText || "Request failed");
}
