function isUniqueConstraintError(error) {
  if (!error) return false;
  if (error.code === 'P2002') return true;
  if (error.code === 'ER_DUP_ENTRY' || error.errno === 1062) return true;
  const message = String(error.message || '');
  return message.includes('Unique constraint failed') || message.includes('Duplicate entry');
}

function getUniqueConstraintTarget(error) {
  const target = error?.meta?.target;
  if (Array.isArray(target)) return target.join(', ');
  if (typeof target === 'string') return target;
  return '';
}

function isRecordNotFoundError(error) {
  return error?.code === 'P2025';
}

module.exports = {
  isUniqueConstraintError,
  getUniqueConstraintTarget,
  isRecordNotFoundError,
};
