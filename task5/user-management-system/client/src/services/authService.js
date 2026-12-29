import api from './api';

export async function registerUser(payload) {
  const { data } = await api.post('/auth/register', payload);
  return data;
}

export async function loginUser(payload) {
  const { data } = await api.post('/auth/login', payload);
  return data;
}

export async function logoutUser() {
  const { data } = await api.post('/auth/logout');
  return data;
}

export async function fetchCurrentUser(config = {}) {
  const { data } = await api.get('/auth/me', config);
  return data;
}

export async function verifyEmailToken(token) {
  const { data } = await api.post('/auth/verify-email', { token });
  return data;
}
