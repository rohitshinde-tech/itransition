import { useEffect, useMemo, useState } from 'react';
import DashboardLayout from '../layouts/DashboardLayout';
import SummaryCards from '../components/SummaryCards';
import UserToolbar from '../components/UserToolbar';
import UserTable from '../components/UserTable';
import { showConfirmDialog } from '../components/ConfirmDialog';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { useUsers } from '../hooks/useUsers';
import * as userService from '../services/userService';
import { getApiErrorMessage } from '../utils/constants';

export default function DashboardPage() {
  const { user: currentUser, forceLogout } = useAuth();
  const toast = useToast();
  const {
    users,
    summary,
    loading,
    error,
    search,
    setSearch,
    sortBy,
    sortOrder,
    handleSort,
    refreshUsers,
  } = useUsers();

  const [selectedIds, setSelectedIds] = useState([]);
  const [isMutating, setIsMutating] = useState(false);

  // Drop stale selections whenever the visible list changes
  useEffect(() => {
    const visibleIdSet = new Set(users.map((u) => u.id));
    setSelectedIds((prev) => {
      const next = prev.filter((id) => visibleIdSet.has(id));
      return next.length === prev.length ? prev : next;
    });
  }, [users]);

  const selectedUsers = useMemo(
    () => users.filter((u) => selectedIds.includes(u.id)),
    [users, selectedIds]
  );

  const hasSelectedBlocked = useMemo(
    () => selectedUsers.some((u) => u.status === 'BLOCKED'),
    [selectedUsers]
  );

  const handleToggleSelect = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleToggleSelectAll = () => {
    const visibleIds = users.map((u) => u.id);
    const allSelected = visibleIds.length > 0 && visibleIds.every((id) => selectedIds.includes(id));
    setSelectedIds(allSelected ? [] : visibleIds);
  };

  const handleBlock = async () => {
    if (selectedIds.length === 0) return;

    const includesSelf = Boolean(currentUser && selectedIds.includes(currentUser.id));
    const count = selectedIds.length;
    const confirmed = await showConfirmDialog({
      title: `Block ${count} ${count === 1 ? 'user' : 'users'}?`,
      text: includesSelf
        ? 'Your own account is included in this selection. You will be logged out immediately and unable to sign back in until unblocked.'
        : 'Blocked users will be unable to log in and their active sessions will be rejected.',
      confirmButtonText: 'Block',
      variant: 'danger',
    });

    if (!confirmed) return;

    setIsMutating(true);
    try {
      const data = await userService.blockUsers(selectedIds);
      if (data.selfAffected) {
        toast.warning(data.message, 'Account Blocked');
        forceLogout('Your account has been blocked. Contact an administrator for assistance.', true);
        return;
      }

      toast.success(data.message);
      setSelectedIds([]);
      await refreshUsers({ silent: true });
    } catch (err) {
      if (err?.response?.status !== 401) {
        toast.error(getApiErrorMessage(err, 'Failed to block selected users.'));
      }
    } finally {
      setIsMutating(false);
    }
  };

  const handleUnblock = async () => {
    if (selectedIds.length === 0) return;

    setIsMutating(true);
    try {
      const data = await userService.unblockUsers(selectedIds);
      if (data.count > 0) {
        toast.success(data.message);
      } else {
        toast.info(data.message);
      }
      setSelectedIds([]);
      await refreshUsers({ silent: true });
    } catch (err) {
      if (err?.response?.status !== 401) {
        toast.error(getApiErrorMessage(err, 'Failed to unblock selected users.'));
      }
    } finally {
      setIsMutating(false);
    }
  };

  const handleDelete = async () => {
    if (selectedIds.length === 0) return;

    const includesSelf = Boolean(currentUser && selectedIds.includes(currentUser.id));
    const count = selectedIds.length;
    const confirmed = await showConfirmDialog({
      title: `Permanently delete ${count} ${count === 1 ? 'user' : 'users'}?`,
      text: includesSelf
        ? 'Your own account is selected and will be permanently deleted. This action cannot be undone.'
        : 'Selected user accounts will be permanently removed from the database. This action cannot be undone.',
      confirmButtonText: 'Delete Permanently',
      variant: 'danger',
    });

    if (!confirmed) return;

    setIsMutating(true);
    try {
      const data = await userService.deleteUsers(selectedIds);
      if (data.selfAffected) {
        toast.warning(data.message, 'Account Deleted');
        forceLogout('Your account has been permanently deleted.', true);
        return;
      }

      toast.success(data.message);
      setSelectedIds([]);
      await refreshUsers({ silent: true });
    } catch (err) {
      if (err?.response?.status !== 401) {
        toast.error(getApiErrorMessage(err, 'Failed to delete selected users.'));
      }
    } finally {
      setIsMutating(false);
    }
  };

  const handleDeleteUnverified = async () => {
    const unverifiedCount = summary.unverified;
    if (unverifiedCount === 0) return;

    const selfUnverified = currentUser?.status === 'UNVERIFIED';
    const confirmed = await showConfirmDialog({
      title: 'Delete all unverified users?',
      text: selfUnverified
        ? `This will permanently delete all ${unverifiedCount} unverified account(s), including your own unverified account. You will be logged out immediately.`
        : `This will permanently delete all ${unverifiedCount} unverified account(s) from the database. This action cannot be undone.`,
      confirmButtonText: 'Delete Unverified',
      variant: 'danger',
    });

    if (!confirmed) return;

    setIsMutating(true);
    try {
      const data = await userService.deleteUnverifiedUsers();
      if (data.selfAffected) {
        toast.warning(data.message, 'Account Deleted');
        forceLogout('Your unverified account was permanently deleted.', true);
        return;
      }

      if (data.count > 0) {
        toast.success(data.message);
      } else {
        toast.info(data.message);
      }
      setSelectedIds([]);
      await refreshUsers({ silent: true });
    } catch (err) {
      if (err?.response?.status !== 401) {
        toast.error(getApiErrorMessage(err, 'Failed to delete unverified users.'));
      }
    } finally {
      setIsMutating(false);
    }
  };

  return (
    <DashboardLayout>
      <div className="d-flex flex-column flex-sm-row align-items-sm-center justify-content-between gap-2 mb-4">
        <div>
          <h1 className="h4 fw-semibold text-dark mb-1">Users</h1>
          <p className="text-muted small mb-0">
            Monitor account statuses and perform bulk administration tasks.
          </p>
        </div>
      </div>

      <SummaryCards summary={summary} loading={loading && users.length === 0} />

      <section className="ums-card shadow-sm overflow-hidden" aria-label="User registry">
        <UserToolbar
          selectedCount={selectedIds.length}
          hasSelectedBlocked={hasSelectedBlocked}
          unverifiedCount={summary.unverified}
          isMutating={isMutating}
          search={search}
          onSearchChange={setSearch}
          onBlock={handleBlock}
          onUnblock={handleUnblock}
          onDelete={handleDelete}
          onDeleteUnverified={handleDeleteUnverified}
        />

        <UserTable
          users={users}
          currentUserId={currentUser?.id}
          selectedIds={selectedIds}
          onToggleSelect={handleToggleSelect}
          onToggleSelectAll={handleToggleSelectAll}
          sortBy={sortBy}
          sortOrder={sortOrder}
          onSort={handleSort}
          loading={loading}
          error={error}
          onRetry={() => refreshUsers()}
          search={search}
        />

        {!loading && !error && users.length > 0 && (
          <div className="px-3 py-2 border-top bg-light d-flex justify-content-between align-items-center small text-muted">
            <span>
              Showing {users.length} of {summary.total} {summary.total === 1 ? 'user' : 'users'}
            </span>
            {search && <span>Filtered by &ldquo;{search}&rdquo;</span>}
          </div>
        )}
      </section>
    </DashboardLayout>
  );
}
