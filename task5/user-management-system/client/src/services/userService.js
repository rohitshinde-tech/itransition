import api from './api';

export async function fetchUsers({ search = '', sortBy = 'lastLoginAt', sortOrder = 'desc' } = {}) {
  const params = { sortBy, sortOrder };
  if (search.trim()) {
    params.search = search.trim();
  }
  const { data } = await api.get('/users', { params });
  return data;
}

export async function blockUsers(userIds) {
  const { data } = await api.patch('/users/block', { userIds });
  return data;
}

export async function unblockUsers(userIds) {
  const { data } = await api.patch('/users/unblock', { userIds });
  return data;
}

export async function deleteUsers(userIds) {
  const { data } = await api.delete('/users', { data: { userIds } });
  return data;
}

export async function deleteUnverifiedUsers() {
  const { data } = await api.delete('/users/unverified');
  return data;
}
