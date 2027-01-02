const USER_ID_KEY = 'sketchsync_user_id';
const NICKNAME_KEY = 'sketchsync_nickname';

export function generateId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `id-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function getOrCreateUserId() {
  let id = sessionStorage.getItem(USER_ID_KEY);
  if (!id) {
    id = `usr_${generateId()}`;
    sessionStorage.setItem(USER_ID_KEY, id);
  }
  return id;
}

export function getSavedNickname() {
  return sessionStorage.getItem(NICKNAME_KEY) || '';
}

export function saveNickname(nickname) {
  const clean = nickname.trim().replace(/\s+/g, ' ');
  sessionStorage.setItem(NICKNAME_KEY, clean);
  return clean;
}

export function clearNickname() {
  sessionStorage.removeItem(NICKNAME_KEY);
}
