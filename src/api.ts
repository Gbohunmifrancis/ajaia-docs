let currentUserId = localStorage.getItem('ajaia-user') || 'adaeze';
export const getUserId = () => currentUserId;
export const setUserId = (id: string) => {
  currentUserId = id;
  localStorage.setItem('ajaia-user', id);
};

export async function api<T>(path: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(path, {
    ...options,
    headers: { 'Content-Type': 'application/json', 'x-user-id': currentUserId, ...(options.headers || {}) },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data as T;
}
