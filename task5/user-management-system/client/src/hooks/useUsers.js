import { useCallback, useEffect, useState } from 'react';
import * as userService from '../services/userService';
import { getApiErrorMessage } from '../utils/constants';

const EMPTY_SUMMARY = {
  total: 0,
  active: 0,
  blocked: 0,
  unverified: 0,
};

export function useUsers() {
  const [users, setUsers] = useState([]);
  const [summary, setSummary] = useState(EMPTY_SUMMARY);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [sortBy, setSortBy] = useState('lastLoginAt');
  const [sortOrder, setSortOrder] = useState('desc');

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(search);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [search]);

  const loadUsers = useCallback(
    async ({ silent = false } = {}) => {
      if (!silent) {
        setLoading(true);
      }
      setError('');

      try {
        const data = await userService.fetchUsers({
          search: debouncedSearch,
          sortBy,
          sortOrder,
        });
        setUsers(data.users || []);
        setSummary(data.summary || EMPTY_SUMMARY);
        return data;
      } catch (err) {
        // 401 is handled globally by AuthContext/Axios interceptor
        if (err?.response?.status !== 401) {
          setError(getApiErrorMessage(err, 'Failed to load users.'));
        }
        return null;
      } finally {
        setLoading(false);
      }
    },
    [debouncedSearch, sortBy, sortOrder]
  );

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const handleSort = useCallback(
    (field) => {
      if (sortBy === field) {
        setSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'));
      } else {
        setSortBy(field);
        setSortOrder(field === 'lastLoginAt' ? 'desc' : 'asc');
      }
    },
    [sortBy]
  );

  return {
    users,
    summary,
    loading,
    error,
    search,
    setSearch,
    sortBy,
    sortOrder,
    handleSort,
    refreshUsers: loadUsers,
  };
}
