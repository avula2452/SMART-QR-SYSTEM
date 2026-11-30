export interface ApiResponse<T> {
  ok: boolean;
  status: number;
  data: T | null;
  error: string | null;
}

/**
 * Performs a same-origin JSON HTTP request using XMLHttpRequest.
 * Using XHR avoids third-party/iframe fetch wrappers that can block on external bootstrap channels,
 * while guaranteeing standard JSON parsing, timeouts, and error handling.
 */
export function apiJson<T = unknown>(
  url: string,
  options: {
    method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
    body?: unknown;
    timeoutMs?: number;
  } = {}
): Promise<ApiResponse<T>> {
  const { method = 'GET', body, timeoutMs = 15000 } = options;

  return new Promise((resolve) => {
    const xhr = new XMLHttpRequest();
    xhr.open(method, url, true);
    xhr.timeout = timeoutMs;
    xhr.setRequestHeader('Accept', 'application/json');
    xhr.setRequestHeader('Cache-Control', 'no-cache');

    if (body !== undefined) {
      xhr.setRequestHeader('Content-Type', 'application/json');
    }

    xhr.onload = () => {
      let parsed: T | null = null;
      let errMsg: string | null = null;

      try {
        if (xhr.responseText) {
          parsed = JSON.parse(xhr.responseText) as T;
        }
      } catch {
        errMsg = 'Unexpected server response.';
      }

      const ok = xhr.status >= 200 && xhr.status < 300;
      if (!ok && parsed && typeof parsed === 'object' && 'error' in parsed) {
        const rawErr = (parsed as { error?: unknown }).error;
        if (typeof rawErr === 'string') errMsg = rawErr;
      }

      resolve({
        ok,
        status: xhr.status,
        data: parsed,
        error: ok ? null : errMsg || `Request failed (${xhr.status})`,
      });
    };

    xhr.onerror = () => {
      resolve({
        ok: false,
        status: 0,
        data: null,
        error: 'Network error. Please try again.',
      });
    };

    xhr.ontimeout = () => {
      resolve({
        ok: false,
        status: 0,
        data: null,
        error: 'Request timed out. Please try again.',
      });
    };

    try {
      xhr.send(body !== undefined ? JSON.stringify(body) : null);
    } catch {
      resolve({
        ok: false,
        status: 0,
        data: null,
        error: 'Failed to send request.',
      });
    }
  });
}
