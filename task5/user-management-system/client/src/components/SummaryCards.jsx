import {
  BsPeople,
  BsPersonCheck,
  BsPersonSlash,
  BsPersonExclamation,
} from 'react-icons/bs';

const CARDS = [
  {
    key: 'total',
    label: 'Total Users',
    iconBg: 'bg-primary-subtle text-primary',
    Icon: BsPeople,
  },
  {
    key: 'active',
    label: 'Active Users',
    iconBg: 'bg-success-subtle text-success',
    Icon: BsPersonCheck,
  },
  {
    key: 'blocked',
    label: 'Blocked Users',
    iconBg: 'bg-danger-subtle text-danger',
    Icon: BsPersonSlash,
  },
  {
    key: 'unverified',
    label: 'Unverified Users',
    iconBg: 'bg-warning-subtle text-warning-emphasis',
    Icon: BsPersonExclamation,
  },
];

export default function SummaryCards({ summary, loading }) {
  return (
    <div className="row g-3 mb-4">
      {CARDS.map(({ key, label, iconBg, Icon }) => (
        <div key={key} className="col-6 col-xl-3">
          <div className="ums-card h-100 p-3 d-flex align-items-center justify-content-between gap-2">
            <div>
              <div className="text-muted small fw-medium mb-1">{label}</div>
              <div className="fs-4 fw-semibold text-dark lh-1">
                {loading ? '—' : summary?.[key] ?? 0}
              </div>
            </div>
            <div className={`ums-metric-icon ${iconBg}`} aria-hidden="true">
              <Icon />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
