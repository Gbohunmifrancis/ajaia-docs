export class ApiError extends Error {
  constructor(public status: number, message: string, public data: Record<string, unknown> = {}) {
    super(message);
  }
}

/** fetch wrapper: same-origin cookies, JSON in/out, server error messages surfaced as ApiError. */
export async function api<T>(path: string, init: RequestInit & { json?: unknown } = {}): Promise<T> {
  const { json, ...rest } = init;
  const headers = new Headers(rest.headers);
  if (json !== undefined) headers.set('content-type', 'application/json');
  let res: Response;
  try {
    res = await fetch(path, { credentials: 'same-origin', ...rest, headers,
      body: json !== undefined ? JSON.stringify(json) : rest.body });
  } catch {
    throw new ApiError(0, 'You appear to be offline. Check your connection and try again.');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, data.error ?? `Request failed (${res.status}).`, data);
  return data as T;
}

export const upload = <T,>(path: string, file: File) => {
  const body = new FormData();
  body.append('file', file);
  return api<T>(path, { method: 'POST', body });
};

export const errorMessage = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong.');
