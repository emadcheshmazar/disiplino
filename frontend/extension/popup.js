import { APP_URL } from "./config.js";
import {
  ApiError,
  completeTask,
  createLabel,
  createSubtask,
  createTask,
  fetchToday,
  login,
  logout,
  postponeTask,
  recordHabit,
  uncompleteTask,
  updateSubtask,
  updateTaskLabels,
} from "./api.js";
import { clearSession, loadSession, saveSession } from "./storage.js";

const els = {
  subtitle: document.getElementById("subtitle"),
  loginView: document.getElementById("login-view"),
  mainView: document.getElementById("main-view"),
  loginForm: document.getElementById("login-form"),
  emailInput: document.getElementById("email-input"),
  passwordInput: document.getElementById("password-input"),
  loginError: document.getElementById("login-error"),
  createForm: document.getElementById("create-form"),
  titleInput: document.getElementById("title-input"),
  priorityInput: document.getElementById("priority-input"),
  statusLine: document.getElementById("status-line"),
  taskList: document.getElementById("task-list"),
  habitList: document.getElementById("habit-list"),
  tasksEmpty: document.getElementById("tasks-empty"),
  habitsEmpty: document.getElementById("habits-empty"),
  refreshBtn: document.getElementById("refresh-btn"),
  logoutBtn: document.getElementById("logout-btn"),
  openAppBtn: document.getElementById("open-app-btn"),
};

/** @type {{ profileToken: string, displayName?: string, email?: string } | null} */
let session = null;
let busy = false;
/** @type {string | null} */
let expandedTaskId = null;
/** @type {Array<any>} */
let labelsCache = [];

function setStatus(message, isError = false) {
  els.statusLine.textContent = message ?? "";
  els.statusLine.classList.toggle("error", Boolean(isError && message));
}

function showLoginError(message) {
  els.loginError.hidden = !message;
  els.loginError.textContent = message ?? "";
}

function setBusy(next) {
  busy = next;
  els.refreshBtn.disabled = next;
  els.logoutBtn.disabled = next;
  for (const button of document.querySelectorAll("button[type='submit']")) {
    button.disabled = next;
  }
}

function isTaskDone(task) {
  return task.occurrence_status === "completed" || task.status === "completed";
}

function priorityLabel(priority) {
  if (priority === "frog") return "قورباغه";
  if (priority === "important") return "مهم";
  return "عادی";
}

function taskLabelIds(task) {
  return (task.labels ?? []).map((label) => label.id);
}

function renderTasks(tasks) {
  els.taskList.replaceChildren();
  els.tasksEmpty.hidden = tasks.length > 0;
  for (const task of tasks) {
    const done = isTaskDone(task);
    const expanded = expandedTaskId === task.id;
    const li = document.createElement("li");
    li.className = `row task-row${done ? " done" : ""}${expanded ? " is-open" : ""}`;

    const main = document.createElement("div");
    main.className = "task-main";

    const check = document.createElement("input");
    check.type = "checkbox";
    check.className = "check";
    check.checked = done;
    check.addEventListener("click", (event) => event.stopPropagation());
    check.addEventListener("change", () => {
      void onToggleTask(task, check.checked);
    });

    const body = document.createElement("button");
    body.type = "button";
    body.className = "task-toggle";
    body.setAttribute("aria-expanded", expanded ? "true" : "false");

    const title = document.createElement("p");
    title.className = "title";
    const dot = document.createElement("span");
    dot.className = `priority ${task.priority || "normal"}`;
    title.append(dot, document.createTextNode(task.title));

    const meta = document.createElement("p");
    meta.className = "meta";
    const labelNames = (task.labels ?? []).map((label) => label.title).join(" · ");
    const subCount = Array.isArray(task.subtasks) ? task.subtasks.length : 0;
    meta.textContent = [priorityLabel(task.priority || "normal"), labelNames, subCount ? `${subCount} ساب‌تسک` : ""]
      .filter(Boolean)
      .join(" · ");

    body.append(title, meta);
    body.addEventListener("click", () => {
      expandedTaskId = expanded ? null : task.id;
      renderTasks(tasks);
    });

    main.append(check, body);
    li.append(main);

    if (expanded) {
      li.append(buildTaskPanel(task));
    }

    els.taskList.append(li);
  }
}

function buildTaskPanel(task) {
  const panel = document.createElement("div");
  panel.className = "task-panel";
  const done = isTaskDone(task);

  const labelsBlock = document.createElement("div");
  labelsBlock.className = "panel-block";
  const labelsTitle = document.createElement("p");
  labelsTitle.className = "panel-title";
  labelsTitle.textContent = "لیبل‌ها";
  const labelRow = document.createElement("div");
  labelRow.className = "chip-row";
  const selected = new Set(taskLabelIds(task));
  for (const label of labelsCache) {
    const chip = document.createElement("button");
    chip.type = "button";
    chip.className = `chip${selected.has(label.id) ? " is-selected" : ""}`;
    chip.disabled = busy || done;
    const swatch = document.createElement("span");
    swatch.className = "chip-swatch";
    swatch.style.background = label.color;
    chip.append(swatch, document.createTextNode(label.title));
    chip.addEventListener("click", () => {
      const next = new Set(selected);
      if (next.has(label.id)) next.delete(label.id);
      else next.add(label.id);
      void onUpdateLabels(task, [...next]);
    });
    labelRow.append(chip);
  }
  const addLabel = document.createElement("div");
  addLabel.className = "inline-row";
  const labelInput = document.createElement("input");
  labelInput.type = "text";
  labelInput.maxLength = 48;
  labelInput.placeholder = "لیبل جدید…";
  const labelAddBtn = document.createElement("button");
  labelAddBtn.type = "button";
  labelAddBtn.textContent = "افزودن";
  labelAddBtn.addEventListener("click", () => {
    const title = labelInput.value.trim();
    if (!title) return;
    void onCreateLabel(task, title);
  });
  addLabel.append(labelInput, labelAddBtn);
  labelsBlock.append(labelsTitle, labelRow, addLabel);

  const subtasksBlock = document.createElement("div");
  subtasksBlock.className = "panel-block";
  const subtasksTitle = document.createElement("p");
  subtasksTitle.className = "panel-title";
  subtasksTitle.textContent = "ساب‌تسک‌ها";
  const subList = document.createElement("ul");
  subList.className = "subtask-list";
  for (const subtask of task.subtasks ?? []) {
    const item = document.createElement("li");
    const subCheck = document.createElement("input");
    subCheck.type = "checkbox";
    subCheck.checked = Boolean(subtask.completed_at);
    subCheck.disabled = busy;
    subCheck.addEventListener("change", () => {
      void onToggleSubtask(task, subtask, subCheck.checked);
    });
    const text = document.createElement("span");
    text.textContent = subtask.title;
    if (subtask.completed_at) text.className = "done-text";
    item.append(subCheck, text);
    subList.append(item);
  }
  const addSub = document.createElement("div");
  addSub.className = "inline-row";
  const subInput = document.createElement("input");
  subInput.type = "text";
  subInput.maxLength = 160;
  subInput.placeholder = "ساب‌تسک جدید…";
  const subAddBtn = document.createElement("button");
  subAddBtn.type = "button";
  subAddBtn.textContent = "افزودن";
  subAddBtn.addEventListener("click", () => {
    const title = subInput.value.trim();
    if (!title) return;
    void onCreateSubtask(task, title);
  });
  addSub.append(subInput, subAddBtn);
  subtasksBlock.append(subtasksTitle, subList, addSub);

  panel.append(labelsBlock, subtasksBlock);

  if (!done) {
    const tomorrowBtn = document.createElement("button");
    tomorrowBtn.type = "button";
    tomorrowBtn.className = "secondary-btn panel-action";
    tomorrowBtn.textContent = "انتقال به فردا";
    tomorrowBtn.disabled = busy;
    tomorrowBtn.addEventListener("click", () => {
      void onMoveTomorrow(task);
    });
    panel.append(tomorrowBtn);
  }

  return panel;
}

function renderHabits(habits) {
  els.habitList.replaceChildren();
  els.habitsEmpty.hidden = habits.length > 0;
  for (const habit of habits) {
    const measured = habit.minimum_value != null;
    const li = document.createElement("li");
    li.className = `row${habit.is_completed ? " done" : ""}`;

    const check = document.createElement("input");
    check.type = "checkbox";
    check.className = "check";
    check.checked = Boolean(habit.is_completed);
    check.disabled = measured;
    if (!measured) {
      check.addEventListener("change", () => {
        void onToggleHabit(habit, check.checked);
      });
    }

    const body = document.createElement("div");
    const title = document.createElement("p");
    title.className = "title";
    title.textContent = habit.title;

    const meta = document.createElement("p");
    meta.className = "meta";
    const streak = habit.streak ? ` · streak ${habit.streak}` : "";
    if (measured) {
      meta.textContent = `حداقل ${habit.minimum_value}${habit.unit ? ` ${habit.unit}` : ""}${streak}`;
    } else {
      meta.textContent = streak ? streak.replace(/^ · /, "") : "عادت روزانه";
    }

    body.append(title, meta);

    if (measured) {
      const row = document.createElement("div");
      row.className = "measured";
      const input = document.createElement("input");
      input.type = "number";
      input.min = "0";
      input.step = "any";
      input.placeholder = habit.unit || "مقدار";
      input.value = habit.value ?? "";
      const save = document.createElement("button");
      save.type = "button";
      save.textContent = "ثبت";
      save.addEventListener("click", () => {
        const raw = input.value.trim();
        const value = raw === "" ? null : Number(raw);
        if (value == null || Number.isNaN(value) || value < 0) {
          setStatus("مقدار معتبر وارد کن.", true);
          return;
        }
        void onToggleHabit(habit, true, value);
      });
      row.append(input, save);
      body.append(row);
    }

    li.append(check, body);
    els.habitList.append(li);
  }
}

async function loadToday(message = "به‌روز شد.") {
  if (!session?.profileToken) return;
  setStatus("در حال همگام‌سازی…");
  try {
    const data = await fetchToday(session.profileToken);
    labelsCache = data.labels ?? [];
    renderTasks(data.tasks);
    renderHabits(data.habits);
    els.subtitle.textContent = session.displayName
      ? `${session.displayName} · امروز`
      : "امروز";
    setStatus(message);
  } catch (error) {
    if (error instanceof ApiError && (error.status === 401 || error.status === 403)) {
      await clearSession();
      session = null;
      showViews();
      showLoginError("نشست منقضی شده. دوباره وارد شو.");
      return;
    }
    setStatus(error instanceof Error ? error.message : "همگام‌سازی ناموفق بود.", true);
    throw error;
  }
}

async function refreshToday(message = "به‌روز شد.") {
  if (!session?.profileToken || busy) return;
  setBusy(true);
  try {
    await loadToday(message);
  } catch {
    // status already set in loadToday
  } finally {
    setBusy(false);
  }
}

function showViews() {
  const loggedIn = Boolean(session?.profileToken);
  els.loginView.hidden = loggedIn;
  els.mainView.hidden = !loggedIn;
  els.refreshBtn.hidden = !loggedIn;
  els.logoutBtn.hidden = !loggedIn;
  if (!loggedIn) {
    els.subtitle.textContent = "ورود برای سینک";
  }
}

async function runTaskMutation(action, successMessage) {
  if (!session?.profileToken || busy) return;
  setBusy(true);
  try {
    await action(session.profileToken);
    await loadToday(successMessage);
  } catch (error) {
    setStatus(error instanceof Error ? error.message : "خطا در به‌روزرسانی تسک.", true);
    try {
      await loadToday("");
    } catch {
      // ignore secondary refresh failure
    }
  } finally {
    setBusy(false);
  }
}

async function onToggleTask(task, shouldComplete) {
  await runTaskMutation(async (token) => {
    if (shouldComplete) await completeTask(token, task);
    else await uncompleteTask(token, task);
  }, "ذخیره و همگام شد.");
}

async function onUpdateLabels(task, labelIds) {
  await runTaskMutation(async (token) => {
    await updateTaskLabels(token, task.id, labelIds);
  }, "لیبل‌ها ذخیره شد.");
}

async function onCreateLabel(task, title) {
  await runTaskMutation(async (token) => {
    const label = await createLabel(token, title);
    const nextIds = [...new Set([...taskLabelIds(task), label.id])];
    await updateTaskLabels(token, task.id, nextIds);
  }, "لیبل اضافه شد.");
}

async function onToggleSubtask(task, subtask, isCompleted) {
  await runTaskMutation(async (token) => {
    await updateSubtask(token, task.id, subtask.id, isCompleted);
  }, "ساب‌تسک به‌روز شد.");
}

async function onCreateSubtask(task, title) {
  await runTaskMutation(async (token) => {
    await createSubtask(token, task.id, title);
  }, "ساب‌تسک اضافه شد.");
}

async function onMoveTomorrow(task) {
  if (!window.confirm("این تسک به فردا منتقل شود؟")) return;
  await runTaskMutation(async (token) => {
    await postponeTask(token, task);
    if (expandedTaskId === task.id) expandedTaskId = null;
  }, "به فردا منتقل شد.");
}

async function onToggleHabit(habit, isCompleted, value = null) {
  if (!session?.profileToken || busy) return;
  setBusy(true);
  try {
    await recordHabit(session.profileToken, habit, isCompleted, value);
    await loadToday("عادت ذخیره شد.");
  } catch (error) {
    setStatus(error instanceof Error ? error.message : "خطا در ثبت عادت.", true);
    try {
      await loadToday("");
    } catch {
      // ignore secondary refresh failure
    }
  } finally {
    setBusy(false);
  }
}

els.loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (busy) return;
  showLoginError("");
  setBusy(true);
  try {
    const email = els.emailInput.value.trim();
    const password = els.passwordInput.value;
    const result = await login(email, password);
    session = {
      profileToken: result.profile_token,
      displayName: result.display_name,
      email,
    };
    await saveSession(session);
    showViews();
    await loadToday("وارد شدی.");
  } catch (error) {
    showLoginError(error instanceof Error ? error.message : "ورود ناموفق بود.");
  } finally {
    setBusy(false);
  }
});

els.createForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!session?.profileToken || busy) return;
  const title = els.titleInput.value.trim();
  if (!title) return;
  setBusy(true);
  try {
    await createTask(session.profileToken, title, els.priorityInput.value);
    els.titleInput.value = "";
    await loadToday("تسک اضافه شد.");
  } catch (error) {
    setStatus(error instanceof Error ? error.message : "افزودن تسک ناموفق بود.", true);
  } finally {
    setBusy(false);
  }
});

els.refreshBtn.addEventListener("click", () => {
  void refreshToday();
});

els.logoutBtn.addEventListener("click", async () => {
  if (busy) return;
  setBusy(true);
  try {
    if (session?.profileToken) {
      await logout(session.profileToken).catch(() => null);
    }
  } finally {
    await clearSession();
    session = null;
    expandedTaskId = null;
    labelsCache = [];
    showViews();
    setBusy(false);
  }
});

els.openAppBtn.addEventListener("click", () => {
  void chrome.tabs.create({ url: APP_URL });
});

(async () => {
  session = await loadSession();
  showViews();
  if (session?.profileToken) {
    await refreshToday("آماده است.");
  }
})();
