const HEX_COLOR_REGEX = /^#[0-9a-fA-F]{6}$/;
const UUID_OR_ID_REGEX = /^[a-zA-Z0-9_-]{4,64}$/;

export function normalizeNickname(raw) {
  if (typeof raw !== 'string') {
    return { valid: false, error: 'Nickname must be text.' };
  }
  const trimmed = raw.trim().replace(/\s+/g, ' ');
  if (!trimmed) {
    return { valid: false, error: 'Please enter a nickname to continue.' };
  }
  if (trimmed.length > 40) {
    return { valid: false, error: 'Nickname must be 40 characters or fewer.' };
  }
  return { valid: true, value: trimmed };
}

export function normalizeBoardName(raw) {
  if (typeof raw !== 'string') {
    return { valid: false, error: 'Board name must be text.' };
  }
  const trimmed = raw.trim().replace(/\s+/g, ' ');
  if (!trimmed) {
    return { valid: false, error: 'Board name cannot be empty.' };
  }
  if (trimmed.length > 80) {
    return { valid: false, error: 'Board name must be 80 characters or fewer.' };
  }
  return { valid: true, value: trimmed };
}

export function isValidId(value) {
  return typeof value === 'string' && UUID_OR_ID_REGEX.test(value);
}

export function isFiniteNumber(value) {
  return typeof value === 'number' && Number.isFinite(value);
}

export function clampNumber(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export function isValidHexColor(color) {
  return typeof color === 'string' && HEX_COLOR_REGEX.test(color);
}

export function sanitizeBrushSize(size) {
  if (!isFiniteNumber(size)) return null;
  return clampNumber(Math.round(size * 10) / 10, 1, 64);
}
