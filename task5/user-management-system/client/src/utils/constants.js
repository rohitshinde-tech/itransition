export const STATUS_LABELS = {
  ACTIVE: 'Active',
  BLOCKED: 'Blocked',
  UNVERIFIED: 'Unverified',
};

export function getApiErrorMessage(error, fallback = 'Something went wrong. Please try again.') {
  return error?.response?.data?.message || error?.message || fallback;
}
