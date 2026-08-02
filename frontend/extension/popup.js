import { APP_URL } from "./config.js";
import {
  ApiError,
  completeTask,
  createTask,
  fetchToday,
  login,
  logout,
  recordHabit,
  uncompleteTask,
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

function renderTasks(tasks) {
  els.taskList.replaceChildren();
  els.tasksEmpty.hidden = tasks.length > 0;
  for (const task of tasks) {
    const li = document.createElement("li");
    li.className = `row${isTaskDone(task) ? " done" : ""}`;

    const check = document.createElement("input");
    check.type = "checkbox";
    check.className = "check";
    check.checked = isTaskDone(task);
    check.addEventListener("change", () => {
      void onToggleTask(task, check.checked);
    });

    const body = document.createElement("div");
    const title = document.createElement("p");
    title.className = "title";
    const dot = document.createElement("span");
    dot.className = `priority ${task.priority || "normal"}`;
    title.append(dot, document.createTextNode(task.title));

    const meta = document.createElement("p");
    meta.className = "meta";
    meta.textContent = priorityLabel(task.priority || "normal");

    body.append(title, meta);
    li.append(check, body);
    els.taskList.append(li);
  }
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

async function onToggleTask(task, shouldComplete) {
  if (!session?.profileToken || busy) return;
  setBusy(true);
  try {
    if (shouldComplete) {
      await completeTask(session.profileToken, task);
    } else {
      await uncompleteTask(session.profileToken, task);
    }
    await loadToday("ذخیره و همگام شد.");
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
    const tokens = await login(email, password);
    session = {
      profileToken: tokens.profile_token,
      accessToken: tokens.access_token,
      refreshToken: tokens.refresh_token,
      displayName: tokens.profile?.display_name ?? "",
      email,
    };
    await saveSession(session);
    els.passwordInput.value = "";
    showViews();
    await loadToday("وارد شدی. داده از سرور گرفته شد.");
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
    await createTask(session.profileToken, title, els.priorityInput.value || "normal");
    els.titleInput.value = "";
    await loadToday("تسک ساخته و همگام شد.");
  } catch (error) {
    setStatus(error instanceof Error ? error.message : "ساخت تسک ناموفق بود.", true);
  } finally {
    setBusy(false);
  }
});

els.refreshBtn.addEventListener("click", () => {
  void refreshToday("به‌روزرسانی از سرور انجام شد.");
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
    showViews();
    setBusy(false);
  }
});

els.openAppBtn.addEventListener("click", () => {
  void chrome.tabs.create({ url: APP_URL });
});

async function boot() {
  session = await loadSession();
  showViews();
  if (session?.profileToken) {
    setBusy(true);
    try {
      await loadToday("");
    } catch {
      // status already set
    } finally {
      setBusy(false);
    }
  }
}

void boot();
