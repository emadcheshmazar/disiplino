import { API_BASE_URL } from "./config.js";

export class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

function todayIso() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

async function parseError(response) {
  const body = await response.json().catch(() => ({}));
  const detail = body?.detail;
  if (typeof detail === "string") {
    return detail;
  }
  if (Array.isArray(detail)) {
    return detail.map((item) => item.msg ?? JSON.stringify(item)).join(" · ");
  }
  return `Request failed (${response.status})`;
}

async function request(path, { method = "GET", token, body } = {}) {
  const headers = {
    Accept: "application/json",
  };
  if (body !== undefined) {
    headers["Content-Type"] = "application/json";
  }
  if (token) {
    headers["X-Disiplino-Profile-Token"] = token;
  }
  const response = await fetch(`${API_BASE_URL}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (response.status === 204) {
    return null;
  }
  if (!response.ok) {
    throw new ApiError(await parseError(response), response.status);
  }
  return response.json();
}

export function login(email, password) {
  return request("/auth/login", {
    method: "POST",
    body: { email, password },
  });
}

export function logout(token) {
  return request("/auth/logout", { method: "POST", token });
}

export async function fetchToday(token) {
  const day = todayIso();
  await request("/tasks/rollover", {
    method: "POST",
    token,
    body: { today: day },
  }).catch(() => null);
  const [tasks, habits] = await Promise.all([
    request(`/tasks/today?day=${encodeURIComponent(day)}`, { token }),
    request(`/habits/today?day=${encodeURIComponent(day)}`, { token }),
  ]);
  return { day, tasks, habits };
}

export function createTask(token, title, priority = "normal") {
  return request("/tasks", {
    method: "POST",
    token,
    body: {
      title,
      placement: "today",
      day: todayIso(),
      priority,
    },
  });
}

export function completeTask(token, task) {
  return request(`/tasks/${task.id}/complete`, {
    method: "POST",
    token,
    body: {
      day: todayIso(),
      occurrence_id: task.occurrence_id ?? null,
    },
  });
}

export function uncompleteTask(token, task) {
  return request(`/tasks/${task.id}/uncomplete`, {
    method: "POST",
    token,
    body: {
      day: todayIso(),
      occurrence_id: task.occurrence_id ?? null,
    },
  });
}

export function recordHabit(token, habit, isCompleted, value = null) {
  return request(`/habits/${habit.id}/log`, {
    method: "POST",
    token,
    body: {
      day: todayIso(),
      is_completed: isCompleted,
      value,
    },
  });
}

export { todayIso };
