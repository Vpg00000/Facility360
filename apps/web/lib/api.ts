const API_BASE =
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api/v1";

export class ApiClientError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly status: number,
    public readonly details?: unknown
  ) {
    super(message);
  }
}

export function getCsrfCookie(): string | null {
  if (typeof document === "undefined") return null;
  for (const part of document.cookie.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    if (part.slice(0, idx).trim() === "f360_csrf") {
      return decodeURIComponent(part.slice(idx + 1).trim());
    }
  }
  return null;
}

let inflightRefresh: Promise<string | null> | null = null;

export async function refreshAccessToken(): Promise<string | null> {
  if (typeof window === "undefined") return null;

  if (!inflightRefresh) {
    inflightRefresh = (async () => {
      try {
        const headers: Record<string, string> = { "Content-Type": "application/json" };
        const csrf = getCsrfCookie();
        if (csrf) headers["X-CSRF-Token"] = csrf;

        const res = await fetch(`${API_BASE}/auth/refresh`, {
          method: "POST",
          headers,
          body: JSON.stringify({}),
          credentials: "include",
          cache: "no-store",
        });
        if (!res.ok) {
          window.dispatchEvent(new CustomEvent("f360:session-expired"));
          return null;
        }
        const json = await res.json().catch(() => ({}));
        const data = json?.data ?? json;
        if (!data?.accessToken) return null;
        window.dispatchEvent(
          new CustomEvent("f360:tokens-refreshed", {
            detail: { accessToken: data.accessToken },
          })
        );
        return data.accessToken as string;
      } catch {
        return null;
      } finally {
        inflightRefresh = null;
      }
    })();
  }
  return inflightRefresh;
}

export async function apiRequest<T>(
  path: string,
  options: {
    method?: string;
    body?: unknown;
    token?: string | null;
    tenantId?: string | null;
    propertyId?: string | null;
  } = {}
): Promise<T> {
  const send = async (bearer?: string | null) => {
    const method = (options.method ?? "GET").toUpperCase();
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };
    if (bearer) {
      headers.Authorization = `Bearer ${bearer}`;
    }
    if (options.tenantId) {
      headers["X-Tenant-Id"] = options.tenantId;
    }
    if (options.propertyId) {
      headers["X-Property-Id"] = options.propertyId;
    }
    if (!["GET", "HEAD", "OPTIONS"].includes(method)) {
      const csrf = getCsrfCookie();
      if (csrf) headers["X-CSRF-Token"] = csrf;
    }

    return fetch(`${API_BASE}${path}`, {
      method,
      headers,
      credentials: "include",
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      cache: "no-store",
    });
  };

  let res = await send(options.token);
  if (
    res.status === 401 &&
    options.token &&
    path !== "/auth/refresh" &&
    path !== "/auth/login" &&
    typeof window !== "undefined"
  ) {
    const freshToken = await refreshAccessToken();
    if (freshToken) {
      res = await send(freshToken);
    }
  }

  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ApiClientError(
      json?.error?.code ?? "REQUEST_FAILED",
      json?.error?.message ?? `Request failed (${res.status})`,
      res.status,
      json?.error?.details
    );
  }
  return (json.data ?? json) as T;
}
