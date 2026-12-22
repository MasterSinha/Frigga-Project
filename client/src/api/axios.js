import axios from 'axios';
import {
  clearAccessToken,
  getAccessToken,
  setAccessToken,
} from './tokenStore';

const BASE_URL = import.meta.env.VITE_API_BASE_URL || '/api/v1';

const AUTH_SKIP_REFRESH_PATHS = [
  '/auth/login',
  '/auth/register',
  '/auth/refresh',
  '/auth/logout',
];

let refreshPromise = null;
let authCallbacks = {
  onTokenRefreshed: null,
  onAuthFailure: null,
};

export function setAuthCallbacks(callbacks = {}) {
  authCallbacks = {
    onTokenRefreshed: callbacks.onTokenRefreshed || null,
    onAuthFailure: callbacks.onAuthFailure || null,
  };
}

export function normalizeApiError(error) {
  if (error?.isNormalizedApiError) {
    return error;
  }

  const status = error?.response?.status ?? 0;
  const payload = error?.response?.data;
  const code =
    payload?.error?.code ||
    (status === 0 ? 'NETWORK_ERROR' : 'API_ERROR');
  const message =
    payload?.message ||
    (status === 401
      ? 'Your session has expired. Please sign in again.'
      : status === 403
        ? 'You do not have permission to perform this action.'
        : status === 404
          ? 'The requested resource was not found.'
          : status >= 500
            ? 'A server error occurred. Please try again later.'
            : error?.message || 'An unexpected error occurred.');

  const normalized = new Error(message);
  normalized.isNormalizedApiError = true;
  normalized.status = status;
  normalized.code = code;
  normalized.details = payload?.error?.details || null;
  normalized.requestId = payload?.requestId || null;
  return normalized;
}

// Separate bare client for refresh calls so it never triggers response interceptors recursively
export const refreshClient = axios.create({
  baseURL: BASE_URL,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
});

export const apiClient = axios.create({
  baseURL: BASE_URL,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
});

apiClient.interceptors.request.use((config) => {
  const token = getAccessToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }

  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    config.headers['X-Request-Id'] = crypto.randomUUID();
  }

  return config;
});

async function executeSingleFlightRefresh() {
  if (!refreshPromise) {
    refreshPromise = refreshClient
      .post('/auth/refresh')
      .then((res) => {
        const data = res.data?.data;
        if (!data?.accessToken) {
          throw new Error('Refresh response missing access token');
        }
        setAccessToken(data.accessToken);
        authCallbacks.onTokenRefreshed?.(data.user, data.accessToken);
        return data;
      })
      .catch((err) => {
        clearAccessToken();
        authCallbacks.onAuthFailure?.();
        throw normalizeApiError(err);
      })
      .finally(() => {
        refreshPromise = null;
      });
  }

  return refreshPromise;
}

apiClient.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error?.config;
    const status = error?.response?.status;
    const requestUrl = originalRequest?.url || '';

    const shouldSkipRefresh = AUTH_SKIP_REFRESH_PATHS.some((path) =>
      requestUrl.includes(path)
    );

    if (
      status === 401 &&
      originalRequest &&
      !originalRequest._retry &&
      !shouldSkipRefresh
    ) {
      originalRequest._retry = true;
      try {
        const refreshed = await executeSingleFlightRefresh();
        originalRequest.headers = originalRequest.headers || {};
        originalRequest.headers.Authorization = `Bearer ${refreshed.accessToken}`;
        return apiClient(originalRequest);
      } catch (refreshErr) {
        return Promise.reject(normalizeApiError(refreshErr));
      }
    }

    return Promise.reject(normalizeApiError(error));
  }
);
