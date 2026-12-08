export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000';
const TOKEN_KEY = 'makerloan.token';

/** Fired on window when the API answers 401 to a request that carried a token (expired or revoked). */
export const UNAUTHORIZED_EVENT = 'makerloan:unauthorized';

// shortcut: token in localStorage (XSS-readable); move to an httpOnly cookie if this goes past the prototype.
export function getToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setToken(token: string | null) {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* storage blocked: session lasts until reload */
  }
}

export class ApiError extends Error {
  constructor(
    /** HTTP status; 0 when the server could not be reached. */
    public status: number,
    message: string,
    /** Parsed response body, if any. */
    public body?: unknown,
  ) {
    super(message);
    this.name = 'ApiError';
  }

  get isUnauthorized() {
    return this.status === 401;
  }

  /** The API refused because of the user's role (R03). */
  get isForbidden() {
    return this.status === 403;
  }

  get isNetworkError() {
    return this.status === 0;
  }
}

/** A readable message for any thrown value — use in catch blocks and toasts. */
export function errorMessage(e: unknown): string {
  if (e instanceof Error) return e.message;
  if (typeof e === 'string') return e;
  return 'Something went wrong.';
}

export type QueryValue = string | number | boolean | null | undefined;
export type Query = Record<string, QueryValue>;

/** Builds "?a=1&b=x", skipping null/undefined/empty values. Returns '' when nothing is left. */
export function toQueryString(query?: Query): string {
  if (!query) return '';
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === null || value === '') continue;
    params.set(key, String(value));
  }
  const s = params.toString();
  return s ? `?${s}` : '';
}

export type ApiInit = RequestInit & { json?: unknown; query?: Query };

/** fetch wrapper: JSON in/out, bearer token, readable error messages from Nest. */
export async function api<T = any>(path: string, init: ApiInit = {}): Promise<T> {
  const { json, query, headers, ...rest } = init;
  const token = getToken();

  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}${toQueryString(query)}`, {
      ...rest,
      headers: {
        ...(json !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...headers,
      },
      body: json !== undefined ? JSON.stringify(json) : rest.body,
      cache: 'no-store',
    });
  } catch {
    throw new ApiError(0, 'Cannot reach the server. Check that the API is running and try again.');
  }

  const text = res.status === 204 ? '' : await res.text().catch(() => '');
  let body: any = null;
  if (text) {
    try {
      body = JSON.parse(text);
    } catch {
      body = text;
    }
  }

  if (!res.ok) {
    if (res.status === 401 && token) {
      setToken(null);
      if (typeof window !== 'undefined') window.dispatchEvent(new Event(UNAUTHORIZED_EVENT));
    }
    const raw = typeof body === 'object' && body ? body.message : undefined;
    const msg = Array.isArray(raw) ? raw.join(' ') : raw;
    throw new ApiError(res.status, msg ?? defaultMessage(res.status), body);
  }
  return body as T;
}

function defaultMessage(status: number) {
  if (status === 401) return 'Please log in to continue.';
  if (status === 403) return 'Your role is not permitted to do this.';
  if (status === 404) return 'Not found.';
  return `Request failed (${status})`;
}

/** GET with an optional query object: apiGet<Fine[]>('/fines', { status: 'unpaid' }) */
export const apiGet = <T = any>(path: string, query?: Query, init?: ApiInit) =>
  api<T>(path, { ...init, method: 'GET', query });

export const apiPost = <T = any>(path: string, json?: unknown, init?: ApiInit) =>
  api<T>(path, { ...init, method: 'POST', json });

export const apiPatch = <T = any>(path: string, json?: unknown, init?: ApiInit) =>
  api<T>(path, { ...init, method: 'PATCH', json });

export const apiDelete = <T = any>(path: string, init?: ApiInit) =>
  api<T>(path, { ...init, method: 'DELETE' });
