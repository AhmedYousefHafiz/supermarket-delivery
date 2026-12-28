import axios, { isAxiosError } from 'axios';
import { env } from '../config/env';
import { useAuthStore } from '../stores/authStore';

export const httpClient = axios.create({
  baseURL: env.apiBaseUrl,
  timeout: 15_000,
  headers: { 'Content-Type': 'application/json' },
});

httpClient.interceptors.request.use((config) => {
  const token = useAuthStore.getState().accessToken;
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

httpClient.interceptors.response.use(
  (response) => response,
  (error: unknown) => {
    // An expired/invalid token on a protected call ends the session; login failures stay local.
    if (
      isAxiosError(error) &&
      error.response?.status === 401 &&
      useAuthStore.getState().accessToken
    ) {
      useAuthStore.getState().logout();
    }
    return Promise.reject(error);
  },
);

interface ApiEnvelope<T> {
  success: true;
  data: T;
}

/** Unwraps the backend `{ success, data }` envelope. */
export async function unwrap<T>(request: Promise<{ data: ApiEnvelope<T> }>): Promise<T> {
  return (await request).data.data;
}

/** Extracts the backend error message when present. */
export function getApiErrorMessage(error: unknown, fallback: string): string {
  if (isAxiosError<{ error?: { message?: string } }>(error)) {
    return error.response?.data?.error?.message ?? fallback;
  }
  return error instanceof Error ? error.message : fallback;
}
