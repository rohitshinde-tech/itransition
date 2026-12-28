import { BsPeopleFill } from 'react-icons/bs';

export default function AppLogo({ compact = false }) {
  return (
    <span className="d-inline-flex align-items-center gap-2 text-decoration-none">
      <span
        className="d-inline-flex align-items-center justify-content-center bg-primary text-white rounded-2"
        style={{ width: compact ? 32 : 36, height: compact ? 32 : 36 }}
        aria-hidden="true"
      >
        <BsPeopleFill size={compact ? 17 : 19} />
      </span>
      <span className="fw-semibold text-dark fs-6 text-nowrap">User Management</span>
    </span>
  );
}
