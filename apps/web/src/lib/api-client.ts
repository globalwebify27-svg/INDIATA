export function getApiBaseUrl(): string {
  if (process.env.NEXT_PUBLIC_API_URL) {
    return process.env.NEXT_PUBLIC_API_URL;
  }
  if (
    typeof window !== "undefined" &&
    window.location.hostname !== "localhost" &&
    window.location.hostname !== "127.0.0.1"
  ) {
    return "https://indiata.onrender.com/api/v1";
  }
  if (process.env.NODE_ENV === "production") {
    return "https://indiata.onrender.com/api/v1";
  }
  return "http://localhost:4000/api/v1";
}

export interface ApiResponse<T> {
  success: boolean;
  statusCode: number;
  message: string;
  data: T;
  meta?: {
    page: number;
    limit: number;
    totalRecords: number;
    totalPages: number;
    hasMore?: boolean;
    nextCursor?: string | null;
    nextCursorId?: string | null;
    nextCursorSerialNumber?: number | null;
  };
  timestamp: string;
  requestId: string;
}

export class ApiError extends Error {
  statusCode: number;
  data?: unknown;
  isAborted?: boolean;

  constructor(message: string, statusCode: number, data?: unknown, isAborted = false) {
    super(message);
    this.name = "ApiError";
    this.statusCode = statusCode;
    this.data = data;
    this.isAborted = isAborted;
  }
}

export interface ApiFetchOptions extends RequestInit {
  /** Skip automatic 401 refresh retry (used internally by auth routes). */
  skipAuthRefresh?: boolean;
  /** Optional Idempotency-Key header for mutation retry deduplication. */
  idempotencyKey?: string;
}

let inFlightRefreshPromise: Promise<string | null> | null = null;

/**
 * Single-flight JWT refresh using `rajtantra_refresh_token`.
 * Concurrent 401 responses await the same refresh request rather than stampeding `/auth/refresh`.
 */
async function refreshAccessToken(baseUrl: string): Promise<string | null> {
  if (typeof window === "undefined") return null;

  if (inFlightRefreshPromise) {
    return inFlightRefreshPromise;
  }

  const refreshToken = localStorage.getItem("rajtantra_refresh_token");
  if (!refreshToken) return null;

  inFlightRefreshPromise = (async () => {
    try {
      const res = await fetch(`${baseUrl}/auth/refresh`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refreshToken }),
      });

      if (localStorage.getItem("rajtantra_refresh_token") !== refreshToken) return null;

      if (res.status === 401 || res.status === 403) {
        localStorage.removeItem("rajtantra_access_token");
        localStorage.removeItem("rajtantra_refresh_token");
        window.dispatchEvent(new CustomEvent("rajtantra:session-expired"));
        return null;
      }
      if (!res.ok) return null;

      const payload = await res.json().catch(() => ({}));
      const tokenContainer = payload?.data?.tokens || payload?.data || payload;
      const nextAccess: string | undefined = tokenContainer?.accessToken;
      const nextRefresh: string | undefined = tokenContainer?.refreshToken;

      if (!nextAccess || localStorage.getItem("rajtantra_refresh_token") !== refreshToken) {
        return null;
      }

      localStorage.setItem("rajtantra_access_token", nextAccess);
      if (nextRefresh) {
        localStorage.setItem("rajtantra_refresh_token", nextRefresh);
      }
      return nextAccess;
    } catch {
      return null;
    }
  })().finally(() => { inFlightRefreshPromise = null; });

  return inFlightRefreshPromise;
}

export function isAbortError(err: unknown): boolean {
  if (!err) return false;
  if (err instanceof ApiError && err.isAborted) return true;
  if (typeof err === "object" && "name" in err && (err as { name?: string }).name === "AbortError") {
    return true;
  }
  return false;
}

/**
 * Standard HTTP fetch wrapper with JWT injection, single-flight 401 refresh retry,
 * AbortSignal passthrough, Idempotency-Key support, and structured error handling.
 */
export async function apiFetch<T>(
  endpoint: string,
  options: ApiFetchOptions = {},
): Promise<ApiResponse<T>> {
  const baseUrl = getApiBaseUrl();
  const url = endpoint.startsWith("http")
    ? endpoint
    : `${baseUrl}${endpoint.startsWith("/") ? "" : "/"}${endpoint}`;

  const { skipAuthRefresh, idempotencyKey, ...fetchInit } = options;

  const buildHeaders = (overrideToken?: string): Headers => {
    const headers = new Headers(fetchInit.headers || {});
    if (!(fetchInit.body instanceof FormData) && !headers.has("Content-Type")) {
      headers.set("Content-Type", "application/json");
    }
    if (idempotencyKey && !headers.has("Idempotency-Key")) {
      headers.set("Idempotency-Key", idempotencyKey);
    }
    if (typeof window !== "undefined") {
      const token = overrideToken ?? localStorage.getItem("rajtantra_access_token");
      if (token && !overrideToken && headers.has("Authorization")) {
        // Keep caller-supplied Authorization header
      } else if (token) {
        headers.set("Authorization", `Bearer ${token}`);
      }
    }
    return headers;
  };

  const isAuthEndpoint =
    endpoint.includes("/auth/login") ||
    endpoint.includes("/auth/refresh") ||
    endpoint.includes("/auth/karyakarta/activate");

  try {
    let response = await fetch(url, {
      ...fetchInit,
      headers: buildHeaders(),
    });

    // Automatic 401 refresh & transparent retry
    if (
      response.status === 401 &&
      !skipAuthRefresh &&
      !isAuthEndpoint &&
      typeof window !== "undefined"
    ) {
      fetchInit.signal?.throwIfAborted();
      const refreshedToken = await refreshAccessToken(baseUrl);
      fetchInit.signal?.throwIfAborted();
      if (refreshedToken) {
        response = await fetch(url, {
          ...fetchInit,
          headers: buildHeaders(refreshedToken),
        });
      }
    }

    const body = await response.json().catch(() => {
      fetchInit.signal?.throwIfAborted();
      return {};
    });

    if (!response.ok) {
      let errorMessage =
        body.message ||
        body.error?.message ||
        (typeof body.error === "string" ? body.error : "") ||
        `Request failed with status ${response.status}`;

      const details = body?.error?.details || body?.details;
      if (Array.isArray(details) && details.length > 0) {
        const detailStr = details
          .map((d: any) => `${d.field ? `${d.field}: ` : ""}${d.message}`)
          .join(", ");
        if (detailStr) {
          errorMessage = detailStr;
        }
      }

      throw new ApiError(errorMessage, response.status, body);
    }

    return body as ApiResponse<T>;
  } catch (err: unknown) {
    if (isAbortError(err)) {
      throw new ApiError("Request cancelled", 499, undefined, true);
    }
    if (err instanceof ApiError) {
      throw err;
    }
    const message = err instanceof Error ? err.message : "Network error occurred";
    throw new ApiError(message, 500);
  }
}
