const API_BASE = import.meta.env.VITE_API_URL || '';

async function request(path, options = {}) {
  let response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers || {}),
      },
      ...options,
    });
  } catch {
    throw new Error('Unable to reach the server. Please check that the backend is running.');
  }

  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

  if (!response.ok) {
    const error = new Error(data?.error || `Request failed with status ${response.status}.`);
    error.status = response.status;
    error.code = data?.code;
    throw error;
  }

  return data;
}

export function checkHealth() {
  return request('/api/health');
}

export function fetchBoards() {
  return request('/api/boards');
}

export function createBoardApi({ name, createdBy }) {
  return request('/api/boards', {
    method: 'POST',
    body: JSON.stringify({ name, createdBy }),
  });
}

export function fetchBoardById(boardId) {
  return request(`/api/boards/${encodeURIComponent(boardId)}`);
}
