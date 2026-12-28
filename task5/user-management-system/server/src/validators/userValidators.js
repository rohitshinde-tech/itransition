const { AppError } = require('../utils/errors');

const ALLOWED_SORT_FIELDS = ['lastLoginAt', 'name', 'email', 'createdAt', 'status'];
const ALLOWED_SORT_ORDERS = ['asc', 'desc'];

function validateUserIds(body = {}) {
  const { userIds } = body;

  if (!Array.isArray(userIds) || userIds.length === 0) {
    throw new AppError(
      'Please select at least one user.',
      400,
      'VALIDATION_ERROR',
      { userIds: 'A non-empty array of user IDs is required.' }
    );
  }

  const sanitized = [...new Set(
    userIds
      .filter((id) => typeof id === 'string')
      .map((id) => id.trim())
      .filter((id) => id.length > 0 && id.length <= 64)
  )];

  if (sanitized.length === 0) {
    throw new AppError(
      'Please provide valid user IDs.',
      400,
      'VALIDATION_ERROR',
      { userIds: 'No valid user IDs were provided.' }
    );
  }

  return sanitized;
}

function validateListUsersQuery(query = {}) {
  const search = typeof query.search === 'string' ? query.search.trim().slice(0, 255) : '';
  const requestedSortBy = typeof query.sortBy === 'string' ? query.sortBy.trim() : 'lastLoginAt';
  const requestedOrder = typeof query.sortOrder === 'string' ? query.sortOrder.trim().toLowerCase() : 'desc';

  const sortBy = ALLOWED_SORT_FIELDS.includes(requestedSortBy) ? requestedSortBy : 'lastLoginAt';
  const sortOrder = ALLOWED_SORT_ORDERS.includes(requestedOrder) ? requestedOrder : 'desc';

  return { search, sortBy, sortOrder };
}

module.exports = {
  ALLOWED_SORT_FIELDS,
  ALLOWED_SORT_ORDERS,
  validateUserIds,
  validateListUsersQuery,
};
