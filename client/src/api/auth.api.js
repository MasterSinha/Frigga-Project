import { apiClient, refreshClient } from './axios';

export async function registerApi(payload) {
  const res = await apiClient.post('/auth/register', payload);
  return res.data.data;
}

export async function loginApi(payload) {
  const res = await apiClient.post('/auth/login', payload);
  return res.data.data;
}

export async function logoutApi() {
  const res = await apiClient.post('/auth/logout');
  return res.data;
}

export async function refreshApi() {
  const res = await refreshClient.post('/auth/refresh');
  return res.data.data;
}

export async function getMeApi() {
  const res = await apiClient.get('/auth/me');
  return res.data.data;
}

export async function getSessionsApi() {
  const res = await apiClient.get('/auth/sessions');
  return res.data.data;
}

export async function revokeSessionApi(sessionId) {
  const res = await apiClient.delete(`/auth/sessions/${sessionId}`);
  return res.data;
}

export async function revokeAllSessionsApi() {
  const res = await apiClient.delete('/auth/sessions');
  return res.data.data;
}
