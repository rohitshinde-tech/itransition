import { useEffect, useRef } from 'react';
import {
  BsArrowDown,
  BsArrowUp,
  BsArrowDownUp,
  BsExclamationTriangle,
  BsPeople,
} from 'react-icons/bs';
import StatusBadge from './StatusBadge';
import { formatDateOnly, formatDateTime, formatRelativeTime } from '../utils/formatDate';

function SortIcon({ field, sortBy, sortOrder }) {
  if (sortBy !== field) {
    return <BsArrowDownUp size={12} className="text-muted opacity-75" aria-hidden="true" />;
  }
  return sortOrder === 'asc' ? (
    <BsArrowUp size={12} className="text-primary" aria-hidden="true" />
  ) : (
    <BsArrowDown size={12} className="text-primary" aria-hidden="true" />
  );
}

export default function UserTable({
  users,
  currentUserId,
  selectedIds,
  onToggleSelect,
  onToggleSelectAll,
  sortBy,
  sortOrder,
  onSort,
  loading,
  error,
  onRetry,
  search,
}) {
  const selectAllRef = useRef(null);

  const visibleIds = users.map((u) => u.id);
  const selectedVisibleCount = visibleIds.filter((id) => selectedIds.includes(id)).length;
  const allSelected = visibleIds.length > 0 && selectedVisibleCount === visibleIds.length;
  const someSelected = selectedVisibleCount > 0 && !allSelected;

  useEffect(() => {
    if (selectAllRef.current) {
      selectAllRef.current.indeterminate = someSelected;
    }
  }, [someSelected]);

  if (loading && users.length === 0) {
    return (
      <div className="text-center py-5">
        <div className="spinner-border spinner-border-sm text-primary me-2" role="status" />
        <span className="text-muted small">Loading users...</span>
      </div>
    );
  }

  if (error) {
    return (
      <div className="text-center py-5 px-3">
        <BsExclamationTriangle size={32} className="text-danger mb-2" aria-hidden="true" />
        <div className="fw-semibold text-dark mb-1">Unable to load users</div>
        <p className="text-muted small mb-3">{error}</p>
        <button type="button" className="btn btn-sm btn-primary" onClick={onRetry}>
          Try Again
        </button>
      </div>
    );
  }

  if (users.length === 0) {
    return (
      <div className="text-center py-5 px-3">
        <BsPeople size={34} className="text-muted mb-2 opacity-75" aria-hidden="true" />
        <div className="fw-semibold text-dark mb-1">
          {search ? 'No matching users found' : 'No users found'}
        </div>
        <p className="text-muted small mb-0">
          {search
            ? `No accounts matched "${search}". Try adjusting your search term.`
            : 'Registered user accounts will appear here.'}
        </p>
      </div>
    );
  }

  return (
    <div className="table-responsive">
      <table className="table table-hover mb-0 ums-table">
        <thead>
          <tr>
            <th scope="col" className="ums-checkbox-col">
              <input
                ref={selectAllRef}
                type="checkbox"
                className="form-check-input m-0"
                checked={allSelected}
                onChange={onToggleSelectAll}
                aria-label="Select all users"
              />
            </th>
            <th scope="col">
              <button
                type="button"
                className="ums-sort-button"
                onClick={() => onSort('name')}
              >
                <span>Name</span>
                <SortIcon field="name" sortBy={sortBy} sortOrder={sortOrder} />
              </button>
            </th>
            <th scope="col">
              <button
                type="button"
                className="ums-sort-button"
                onClick={() => onSort('email')}
              >
                <span>Email</span>
                <SortIcon field="email" sortBy={sortBy} sortOrder={sortOrder} />
              </button>
            </th>
            <th scope="col">
              <button
                type="button"
                className="ums-sort-button"
                onClick={() => onSort('lastLoginAt')}
              >
                <span>Last Login</span>
                <SortIcon field="lastLoginAt" sortBy={sortBy} sortOrder={sortOrder} />
              </button>
            </th>
            <th scope="col">Registration Date</th>
            <th scope="col">Status</th>
          </tr>
        </thead>
        <tbody>
          {users.map((user) => {
            const isSelected = selectedIds.includes(user.id);
            const isCurrentUser = user.id === currentUserId;
            const relativeLogin = formatRelativeTime(user.lastLoginAt);
            const rowClasses = [
              isSelected ? 'table-row-selected' : '',
              user.status === 'BLOCKED' ? 'table-row-blocked' : '',
            ]
              .filter(Boolean)
              .join(' ');

            return (
              <tr key={user.id} className={rowClasses}>
                <td className="ums-checkbox-col">
                  <input
                    type="checkbox"
                    className="form-check-input m-0"
                    checked={isSelected}
                    onChange={() => onToggleSelect(user.id)}
                    aria-label={`Select ${user.name}`}
                  />
                </td>
                <td className="user-name-cell fw-medium text-dark text-nowrap">
                  <span>{user.name}</span>
                  {isCurrentUser && (
                    <span className="badge bg-primary-subtle text-primary ms-2 fw-medium">
                      You
                    </span>
                  )}
                </td>
                <td className="text-secondary text-nowrap">{user.email}</td>
                <td className="text-nowrap">
                  <div className="text-dark">{formatDateTime(user.lastLoginAt)}</div>
                  {relativeLogin && (
                    <div className="text-muted" style={{ fontSize: '0.78rem' }}>
                      {relativeLogin}
                    </div>
                  )}
                </td>
                <td className="text-secondary text-nowrap">
                  {formatDateOnly(user.createdAt)}
                </td>
                <td>
                  <StatusBadge status={user.status} />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
