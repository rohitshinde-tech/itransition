const crypto = require('crypto');

function getUniqIdValue() {
  // IMPORTANT: Generate a unique ID for each new user.
  // NOTE: Use Node.js crypto.randomUUID().
  // NOTA BENE: The database primary key remains the final uniqueness guarantee.
  return crypto.randomUUID();
}

module.exports = { getUniqIdValue };
