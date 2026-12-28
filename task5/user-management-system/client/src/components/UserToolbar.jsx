import {
  BsBan,
  BsUnlock,
  BsTrash,
  BsPersonX,
  BsSearch,
  BsX,
} from 'react-icons/bs';

export default function UserToolbar({
  selectedCount,
  hasSelectedBlocked,
  unverifiedCount,
  isMutating,
  search,
  onSearchChange,
  onBlock,
  onUnblock,
  onDelete,
  onDeleteUnverified,
}) {
  const canBlock = selectedCount > 0 && !isMutating;
  const canUnblock = selectedCount > 0 && hasSelectedBlocked && !isMutating;
  const canDelete = selectedCount > 0 && !isMutating;
  const canDeleteUnverified = unverifiedCount > 0 && !isMutating;

  return (
    <div className="d-flex flex-column flex-md-row align-items-stretch align-items-md-center justify-content-between gap-3 p-3 border-bottom bg-white rounded-top">
      {/* Strict assignment toolbar: Block (text), Unblock (icon), Delete (icon), Delete unverified (icon) */}
      <div className="d-flex flex-wrap align-items-center gap-2" role="toolbar" aria-label="User actions">
        <button
          type="button"
          className="btn btn-outline-danger btn-sm d-inline-flex align-items-center gap-2 px-3"
          style={{ height: 36 }}
          disabled={!canBlock}
          onClick={onBlock}
          title="Block selected users"
        >
          <BsBan size={15} aria-hidden="true" />
          <span className="fw-medium">Block</span>
        </button>

        <span className="ums-tooltip-wrapper">
          <button
            type="button"
            className="btn btn-outline-success btn-sm ums-icon-btn"
            disabled={!canUnblock}
            onClick={onUnblock}
            aria-label="Unblock selected users"
          >
            <BsUnlock size={16} aria-hidden="true" />
          </button>
          <span className="ums-tooltip-text" role="tooltip">
            Unblock selected blocked users
          </span>
        </span>

        <span className="ums-tooltip-wrapper">
          <button
            type="button"
            className="btn btn-outline-danger btn-sm ums-icon-btn"
            disabled={!canDelete}
            onClick={onDelete}
            aria-label="Delete selected users"
          >
            <BsTrash size={16} aria-hidden="true" />
          </button>
          <span className="ums-tooltip-text" role="tooltip">
            Delete selected users permanently
          </span>
        </span>

        <span className="ums-tooltip-wrapper">
          <button
            type="button"
            className="btn btn-outline-warning btn-sm ums-icon-btn text-dark"
            disabled={!canDeleteUnverified}
            onClick={onDeleteUnverified}
            aria-label="Delete all unverified users"
          >
            <BsPersonX size={17} aria-hidden="true" />
          </button>
          <span className="ums-tooltip-text" role="tooltip">
            Delete all unverified users ({unverifiedCount})
          </span>
        </span>

        {selectedCount > 0 && (
          <span className="text-muted small ms-1">
            {selectedCount} selected
          </span>
        )}
      </div>

      {/* Search / Filter input */}
      <div className="input-group input-group-sm" style={{ maxWidth: 300 }}>
        <span className="input-group-text bg-light border-end-0 text-muted">
          <BsSearch size={13} aria-hidden="true" />
        </span>
        <input
          type="search"
          className="form-control border-start-0"
          placeholder="Search by name or email..."
          aria-label="Search users by name or email"
          value={search}
          onChange={(e) => onSearchChange(e.target.value)}
        />
        {search && (
          <button
            type="button"
            className="btn btn-outline-secondary border-start-0"
            onClick={() => onSearchChange('')}
            aria-label="Clear search"
          >
            <BsX size={16} />
          </button>
        )}
      </div>
    </div>
  );
}
