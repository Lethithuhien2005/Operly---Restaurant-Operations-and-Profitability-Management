/**
 * Operly Prototype - Base API HTTP Client
 *
 * Provides authenticated HTTP request handling with JWT Bearer token attachment,
 * Vite proxy support, and standardized 401/403/network error handling.
 */

import { getStoredToken, clearAuthSession } from './auth';

const getApiBaseUrl = (): string => {
  if (typeof window !== 'undefined' && window.location.port === '5173') {
    return ''; // Rely on Vite dev server proxy configured in vite.config.js
  }
  return import.meta.env.VITE_API_URL || '';
};

export class ApiError extends Error {
  status: number;
  data?: unknown;
  messages?: string[];
  originalMessage?: string;

  constructor(message: string, status: number, data?: unknown, messages?: string[]) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.data = data;
    this.originalMessage = message;
    this.messages = messages;
  }
}

export async function apiFetch<T>(
  endpoint: string,
  options: RequestInit = {}
): Promise<T> {
  const baseUrl = getApiBaseUrl();
  const cleanEndpoint = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
  const url = `${baseUrl}${cleanEndpoint}`;

  const token = getStoredToken();
  const headers = new Headers(options.headers || {});

  if (!headers.has('Content-Type') && !(options.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }

  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  let response: Response;
  try {
    response = await fetch(url, {
      ...options,
      headers,
    });
  } catch (networkErr: unknown) {
    const message = networkErr instanceof Error ? networkErr.message : 'Network error';
    throw new ApiError(
      `Unable to connect to Operly API server at ${url}. Please ensure the backend is running. (${message})`,
      0
    );
  }

  if (response.status === 401) {
    clearAuthSession();
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('operly:session-expired'));
    }
    throw new ApiError(
      'Session expired or invalid credentials. Please sign in again.',
      401
    );
  }

  if (response.status === 403) {
    let detail = 'Access denied. You need ADMIN or MANAGER role to access this resource.';
    let messages: string[] | undefined;
    let errData: unknown;
    try {
      errData = await response.json();
      if (typeof errData === 'object' && errData !== null && 'message' in errData) {
        const msg = (errData as { message: unknown }).message;
        messages = Array.isArray(msg) ? msg.map(String) : [String(msg)];
        detail = messages.join('; ');
      }
    } catch {
      // Use fallback
    }
    throw new ApiError(detail, 403, errData, messages);
  }

  if (!response.ok) {
    let errorDetail = `Request failed with status ${response.status}`;
    let errData: unknown;
    let messages: string[] | undefined;
    try {
      errData = await response.json();
      if (typeof errData === 'object' && errData !== null && 'message' in errData) {
        const msg = (errData as { message: unknown }).message;
        messages = Array.isArray(msg) ? msg.map(String) : [String(msg)];
        errorDetail = messages.join('; ');
      }
    } catch {
      // Keep default message
    }
    throw new ApiError(errorDetail, response.status, errData, messages);
  }

  if (response.status === 204) {
    return {} as T;
  }

  return response.json() as Promise<T>;
}
