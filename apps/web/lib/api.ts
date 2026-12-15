const API_BASE =
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api/v1";

export class ApiClientError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly status: number
  ) {
    super(message);
  }
}

let inflightRefresh: Promise<string | null> | null = null;

async function refreshAccessToken(): Promise<string | null> {
  if (typeof window === "undefined") return null;
  const rt = localStorage.getItem("f360_refresh_token");
  if (!rt) return null;

  if (!inflightRefresh) {
    inflightRefresh = (async () => {
      try {
        const res = await fetch(`${API_BASE}/auth/refresh`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ refreshToken: rt }),
          cache: "no-store",
        });
        if (!res.ok) return null;
        const json = await res.json().catch(() => ({}));
        const data = json?.data ?? json;
        if (!data?.accessToken) return null;
        localStorage.setItem("f360_access_token", data.accessToken);
        if (data.refreshToken) {
          localStorage.setItem("f360_refresh_token", data.refreshToken);
        }
        window.dispatchEvent(
          new CustomEvent("f360:tokens-refreshed", {
            detail: { accessToken: data.accessToken, refreshToken: data.refreshToken ?? rt },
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

    return fetch(`${API_BASE}${path}`, {
      method: options.method ?? "GET",
      headers,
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
      res.status
    );
  }
  return (json.data ?? json) as T;
}
