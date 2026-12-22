import { apiClient } from './axios';

export async function updateProfileApi(payload) {
  const res = await apiClient.patch('/users/me', payload);
  return res.data.data.user;
}

export async function changePasswordApi(payload) {
  const res = await apiClient.patch('/users/me/password', payload);
  return res.data;
}
