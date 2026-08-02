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

function addDaysIso(isoDay, days) {
  const [year, month, day] = isoDay.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  date.setUTCDate(date.getUTCDate() + days);
  const nextYear = date.getUTCFullYear();
  const nextMonth = String(date.getUTCMonth() + 1).padStart(2, "0");
  const nextDay = String(date.getUTCDate()).padStart(2, "0");
  return `${nextYear}-${nextMonth}-${nextDay}`;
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
  const [tasks, habits, labels] = await Promise.all([
    request(`/tasks/today?day=${encodeURIComponent(day)}`, { token }),
    request(`/habits/today?day=${encodeURIComponent(day)}`, { token }),
    request("/labels", { token }),
  ]);
  return { day, tasks, habits, labels };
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

export function postponeTask(token, task) {
  const fromDay = todayIso();
  return request(`/tasks/${task.id}/postpone`, {
    method: "POST",
    token,
    body: {
      from_day: fromDay,
      to_day: addDaysIso(fromDay, 1),
      occurrence_id: task.occurrence_id ?? null,
    },
  });
}

export function updateTaskLabels(token, taskId, labelIds) {
  return request(`/tasks/${taskId}`, {
    method: "PATCH",
    token,
    body: { label_ids: labelIds },
  });
}

export function createLabel(token, title, color = "#7C5CFC") {
  return request("/labels", {
    method: "POST",
    token,
    body: { title, color },
  });
}

export function createSubtask(token, taskId, title) {
  return request(`/tasks/${taskId}/subtasks`, {
    method: "POST",
    token,
    body: { title },
  });
}

export function updateSubtask(token, taskId, subtaskId, isCompleted) {
  return request(`/tasks/${taskId}/subtasks/${subtaskId}`, {
    method: "PATCH",
    token,
    body: { is_completed: isCompleted },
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

export { todayIso, addDaysIso };
