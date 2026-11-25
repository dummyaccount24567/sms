import axios, { AxiosError, type AxiosResponse } from 'axios';

export const API_BASE_URL =
  (import.meta.env.VITE_API_BASE_URL as string | undefined)?.trim() || 'http://localhost:3000';

export const SESSION_EXPIRED_EVENT = 'erp:session-expired';

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
  withCredentials: false,
  timeout: 30000,
});

api.interceptors.request.use((config) => {
  const token = sessionStorage.getItem('accessToken');
  if (token && !config.url?.startsWith('/auth/')) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response: AxiosResponse) => {
    const contentType = String(response.headers?.['content-type'] ?? '').toLowerCase();
    if (
      response.config.responseType !== 'blob' &&
      contentType.includes('text/html') &&
      typeof response.data === 'string'
    ) {
      return Promise.reject(
        new Error(
          `Backend API at ${API_BASE_URL} returned HTML instead of JSON. Ensure VITE_API_BASE_URL points to the running NestJS server.`,
        ),
      );
    }
    return response;
  },
  (error: AxiosError) => {
    const status = error.response?.status;
    const isAuthEndpoint = error.config?.url?.startsWith('/auth/');
    if (status === 401 && !isAuthEndpoint) {
      sessionStorage.removeItem('accessToken');
      window.dispatchEvent(new CustomEvent(SESSION_EXPIRED_EVENT));
    }
    return Promise.reject(error);
  },
);

export interface ApiErrorInfo {
  message: string;
  details: string[];
  status?: number;
  isForbidden: boolean;
  isUnauthorized: boolean;
  isNetworkError: boolean;
}

export function extractApiError(error: unknown, fallback = 'Request failed.'): ApiErrorInfo {
  if (axios.isAxiosError(error)) {
    const status = error.response?.status;
    const data = error.response?.data as
      | { message?: string | string[]; error?: string; errors?: Array<{ message?: string; row?: number }> }
      | undefined;

    if (!error.response) {
      return {
        message: `Unable to reach backend API at ${API_BASE_URL}. Confirm the server is running and CORS is enabled.`,
        details: [],
        isForbidden: false,
        isUnauthorized: false,
        isNetworkError: true,
      };
    }

    const details: string[] = [];
    if (Array.isArray(data?.message)) {
      details.push(...data.message.map(String));
    }
    if (Array.isArray(data?.errors)) {
      for (const item of data.errors) {
        if (item?.message) {
          details.push(item.row !== undefined ? `Row ${item.row}: ${item.message}` : item.message);
        }
      }
    }

    let message = fallback;
    if (typeof data?.message === 'string' && data.message.trim()) {
      message = data.message;
    } else if (details.length > 0) {
      message = details[0];
    } else if (status === 403) {
      message = 'You do not have permission to perform this action.';
    } else if (status === 401) {
      message = 'Authentication required or session expired.';
    } else if (status === 404) {
      message = 'Requested resource was not found on the backend.';
    } else if (data?.error) {
      message = data.error;
    }

    return {
      message,
      details,
      status,
      isForbidden: status === 403,
      isUnauthorized: status === 401,
      isNetworkError: false,
    };
  }

  if (error instanceof Error) {
    return {
      message: error.message || fallback,
      details: [],
      isForbidden: false,
      isUnauthorized: false,
      isNetworkError: false,
    };
  }

  return {
    message: fallback,
    details: [],
    isForbidden: false,
    isUnauthorized: false,
    isNetworkError: false,
  };
}

export async function downloadAuthenticatedBlob(url: string, fallbackFilename: string): Promise<void> {
  const response = await api.get(url, { responseType: 'blob' });
  const blob = response.data instanceof Blob ? response.data : new Blob([response.data]);
  const disposition = String(response.headers?.['content-disposition'] ?? '');
  const match = disposition.match(/filename="?([^"]+)"?/i);
  const filename = match?.[1] || fallbackFilename;
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
}

/**
 * Helper to normalize array responses when a backend service returns either
 * a bare array `[...]` or a paginated wrapper `{ items: [...], data: [...], rows: [...] }`.
 */
export function unwrapList<T>(payload: unknown): T[] {
  if (Array.isArray(payload)) return payload as T[];
  if (payload && typeof payload === 'object') {
    const obj = payload as Record<string, unknown>;
    for (const key of ['items', 'data', 'rows', 'records', 'results', 'entries']) {
      if (Array.isArray(obj[key])) return obj[key] as T[];
    }
  }
  return [];
}

export default api;
