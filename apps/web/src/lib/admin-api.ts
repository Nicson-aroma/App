import { appConfig } from "./config/app-config";

type FetchOptions = {
  method?: "GET" | "POST" | "PATCH";
  token: string;
  body?: Record<string, unknown>;
};

export async function fetchAdminJson<T>(
  path: string,
  options: FetchOptions,
): Promise<T> {
  const response = await fetch(`${appConfig.apiBaseUrl}/v1/admin${path}`, {
    method: options.method ?? "GET",
    headers: {
      Authorization: `Bearer ${options.token}`,
      "Content-Type": "application/json",
    },
    body: options.body ? JSON.stringify(options.body) : undefined,
    cache: "no-store",
  });

  const payload = (await response.json().catch(() => null)) as
    | { data?: T; error?: { message?: string } }
    | null;

  if (!response.ok || !payload?.data) {
    throw new Error(payload?.error?.message ?? "Admin request failed.");
  }

  return payload.data;
}

export async function fetchAdminText(
  path: string,
  options: FetchOptions,
): Promise<string> {
  const response = await fetch(`${appConfig.apiBaseUrl}/v1/admin${path}`, {
    method: options.method ?? "GET",
    headers: {
      Authorization: `Bearer ${options.token}`,
      "Content-Type": "application/json",
    },
    body: options.body ? JSON.stringify(options.body) : undefined,
    cache: "no-store",
  });

  if (!response.ok) {
    throw new Error("Admin export request failed.");
  }

  return response.text();
}

