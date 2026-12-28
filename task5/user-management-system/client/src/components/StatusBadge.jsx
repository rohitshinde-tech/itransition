import { STATUS_LABELS } from '../utils/constants';

const STATUS_CLASS_MAP = {
  ACTIVE: 'ums-badge ums-badge-active',
  BLOCKED: 'ums-badge ums-badge-blocked',
  UNVERIFIED: 'ums-badge ums-badge-unverified',
};

export default function StatusBadge({ status }) {
  const className = STATUS_CLASS_MAP[status] || 'ums-badge bg-secondary-subtle text-secondary';
  const label = STATUS_LABELS[status] || status || 'Unknown';

  return (
    <span className={className}>
      <span className="ums-status-dot" aria-hidden="true" />
      {label}
    </span>
  );
}
