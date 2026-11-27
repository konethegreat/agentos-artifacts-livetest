(() => {
  "use strict";

  const STORAGE_KEY = "streakkeeper.v1";
  const CATEGORIES = ["General", "Health", "Focus", "Learning", "Mindfulness", "Personal"];
  const SORTS = ["created-asc", "streak-desc", "status", "name-asc", "created-desc"];
  const FILTERS = ["all", "remaining", "done", "archived"];
  const WEEKDAY_LETTERS = ["S", "M", "T", "W", "T", "F", "S"];
  const DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;

  const STARTERS = [
    { name: "Drink 8 glasses of water", category: "Health", note: "Keep a full glass at your desk" },
    { name: "Walk 20 minutes", category: "Health", note: "Step outside after lunch" },
    { name: "Read 15 pages", category: "Learning", note: "Before bed, phone in another room" },
    { name: "Plan tomorrow in 5 minutes", category: "Focus", note: "Write down your top 3 tasks" }
  ];

  let storageAvailable = true;
  let todayKey = getTodayKey();
  let toastTimer = null;
  let undoHandler = null;
  let clearArmed = false;
  let clearArmTimer = null;

  let state = loadState();

  const els = {
    todayDate: document.getElementById("today-date"),
    themeToggle: document.getElementById("theme-toggle"),
    themeLabel: document.getElementById("theme-label"),
    dataOpenBtn: document.getElementById("data-open-btn"),
    storageBanner: document.getElementById("storage-banner"),
    summarySection: document.getElementById("summary-section"),
    summarySubtitle: document.getElementById("summary-subtitle"),
    summaryRatio: document.getElementById("summary-ratio"),
    summaryProgressbar: document.getElementById("summary-progressbar"),
    summaryProgressFill: document.getElementById("summary-progress-fill"),
    statActiveStreaks: document.getElementById("stat-active-streaks"),
    statBestCurrent: document.getElementById("stat-best-current"),
    statTotalTicks: document.getElementById("stat-total-ticks"),
    habitForm: document.getElementById("habit-form"),
    habitName: document.getElementById("habit-name"),
    habitCategory: document.getElementById("habit-category"),
    habitNote: document.getElementById("habit-note"),
    habitFormError: document.getElementById("habit-form-error"),
    toolbarSection: document.getElementById("toolbar-section"),
    filterTabs: Array.from(document.querySelectorAll(".filter-tab")),
    searchInput: document.getElementById("search-input"),
    categoryFilter: document.getElementById("category-filter"),
    sortSelect: document.getElementById("sort-select"),
    emptyFirstRun: document.getElementById("empty-first-run"),
    startFocusBtn: document.getElementById("start-focus-btn"),
    starterChips: document.getElementById("starter-chips"),
    emptyFiltered: document.getElementById("empty-filtered"),
    emptyFilteredTitle: document.getElementById("empty-filtered-title"),
    emptyFilteredDesc: document.getElementById("empty-filtered-desc"),
    resetFiltersBtn: document.getElementById("reset-filters-btn"),
    habitList: document.getElementById("habit-list"),
    editDialog: document.getElementById("edit-dialog"),
    editForm: document.getElementById("edit-form"),
    editId: document.getElementById("edit-id"),
    editName: document.getElementById("edit-name"),
    editCategory: document.getElementById("edit-category"),
    editNote: document.getElementById("edit-note"),
    editFormError: document.getElementById("edit-form-error"),
    editStatCurrent: document.getElementById("edit-stat-current"),
    editStatBest: document.getElementById("edit-stat-best"),
    editStatTotal: document.getElementById("edit-stat-total"),
    editStatSince: document.getElementById("edit-stat-since"),
    editArchiveBtn: document.getElementById("edit-archive-btn"),
    dataDialog: document.getElementById("data-dialog"),
    exportBtn: document.getElementById("export-btn"),
    importFile: document.getElementById("import-file"),
    clearAllBtn: document.getElementById("clear-all-btn"),
    dataFeedback: document.getElementById("data-feedback"),
    toast: document.getElementById("toast"),
    toastMessage: document.getElementById("toast-message"),
    toastUndoBtn: document.getElementById("toast-undo-btn"),
    srAnnouncer: document.getElementById("sr-announcer")
  };

  function pad2(n) {
    return n < 10 ? "0" + n : String(n);
  }

  function formatDateKey(date) {
    return date.getFullYear() + "-" + pad2(date.getMonth() + 1) + "-" + pad2(date.getDate());
  }

  function getTodayKey() {
    return formatDateKey(new Date());
  }

  function isValidDateKey(value) {
    if (typeof value !== "string" || !DATE_KEY_RE.test(value)) {
      return false;
    }
    const parts = value.split("-");
    const y = Number(parts[0]);
    const m = Number(parts[1]);
    const d = Number(parts[2]);
    const dt = new Date(Date.UTC(y, m - 1, d));
    return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
  }

  function dateKeyToDayNumber(key) {
    const parts = key.split("-");
    return Math.floor(Date.UTC(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2])) / 86400000);
  }

  function addDaysToKey(key, delta) {
    const parts = key.split("-");
    const dt = new Date(Date.UTC(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]) + delta));
    return dt.getUTCFullYear() + "-" + pad2(dt.getUTCMonth() + 1) + "-" + pad2(dt.getUTCDate());
  }

  function formatReadableDate(key) {
    const parts = key.split("-");
    const dt = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
    return dt.toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" });
  }

  function formatShortDate(key) {
    const parts = key.split("-");
    const dt = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
    return dt.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
  }

  function generateId() {
    return "h_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 7);
  }

  function defaultState() {
    return {
      version: 1,
      habits: [],
      prefs: {
        filter: "all",
        category: "all",
        sort: "created-asc",
        search: "",
        theme: "system"
      }
    };
  }

  function sanitizeHabit(raw, index) {
    if (!raw || typeof raw !== "object") {
      return null;
    }
    const name = typeof raw.name === "string" ? raw.name.trim().slice(0, 80) : "";
    if (!name) {
      return null;
    }
    const category = CATEGORIES.includes(raw.category) ? raw.category : "General";
    const note = typeof raw.note === "string" ? raw.note.trim().slice(0, 120) : "";
    const createdAt = isValidDateKey(raw.createdAt) ? raw.createdAt : todayKey;
    const createdOrder = Number.isFinite(raw.createdOrder) ? raw.createdOrder : index + 1;
    const archived = Boolean(raw.archived);
    const rawDates = Array.isArray(raw.dates) ? raw.dates : [];
    const uniqueDates = Array.from(new Set(rawDates.filter(isValidDateKey))).sort();
    const id = typeof raw.id === "string" && raw.id.trim() ? raw.id.trim() : generateId();
    return { id, name, category, note, createdAt, createdOrder, archived, dates: uniqueDates };
  }

  function loadState() {
    const base = defaultState();
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        return base;
      }
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object") {
        return base;
      }
      const habits = Array.isArray(parsed.habits)
        ? parsed.habits.map(sanitizeHabit).filter(Boolean)
        : [];
      const prefs = parsed.prefs && typeof parsed.prefs === "object" ? parsed.prefs : {};
      return {
        version: 1,
        habits,
        prefs: {
          filter: FILTERS.includes(prefs.filter) ? prefs.filter : "all",
          category: prefs.category === "all" || CATEGORIES.includes(prefs.category) ? prefs.category : "all",
          sort: SORTS.includes(prefs.sort) ? prefs.sort : "created-asc",
          search: typeof prefs.search === "string" ? prefs.search.slice(0, 80) : "",
          theme: prefs.theme === "light" || prefs.theme === "dark" ? prefs.theme : "system"
        }
      };
    } catch (_err) {
      storageAvailable = false;
      return base;
    }
  }

  function saveState() {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      storageAvailable = true;
      els.storageBanner.hidden = true;
    } catch (_err) {
      storageAvailable = false;
      els.storageBanner.hidden = false;
    }
  }

  function computeStreaks(dates, refToday) {
    const set = new Set(dates);
    const doneToday = set.has(refToday);
    const yesterdayKey = addDaysToKey(refToday, -1);
    let current = 0;
    let cursor = doneToday ? refToday : (set.has(yesterdayKey) ? yesterdayKey : null);
    while (cursor && set.has(cursor)) {
      current += 1;
      cursor = addDaysToKey(cursor, -1);
    }

    let best = 0;
    if (set.size > 0) {
      const sorted = Array.from(set).sort();
      let run = 0;
      let prevDay = null;
      for (let i = 0; i < sorted.length; i += 1) {
        const dayNum = dateKeyToDayNumber(sorted[i]);
        if (prevDay !== null && dayNum === prevDay + 1) {
          run += 1;
        } else {
          run = 1;
        }
        if (run > best) {
          best = run;
        }
        prevDay = dayNum;
      }
    }

    return {
      current,
      best,
      doneToday,
      atRisk: !doneToday && current > 0,
      total: set.size
    };
  }

  function getLast7Days(dates, refToday) {
    const set = new Set(dates);
    const out = [];
    for (let offset = -6; offset <= 0; offset += 1) {
      const key = addDaysToKey(refToday, offset);
      const parts = key.split("-");
      const dt = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
      out.push({
        key,
        letter: WEEKDAY_LETTERS[dt.getDay()],
        label: dt.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" }),
        done: set.has(key),
        isToday: offset === 0
      });
    }
    return out;
  }

  function applyTheme() {
    const theme = state.prefs.theme;
    if (theme === "light" || theme === "dark") {
      document.documentElement.setAttribute("data-theme", theme);
    } else {
      document.documentElement.removeAttribute("data-theme");
    }
    const prefersDark = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
    const isDark = theme === "dark" || (theme === "system" && prefersDark);
    els.themeLabel.textContent = isDark ? "Light" : "Dark";
    els.themeToggle.setAttribute("aria-label", isDark ? "Switch to light theme" : "Switch to dark theme");
  }

  function announce(message) {
    els.srAnnouncer.textContent = "";
    window.requestAnimationFrame(() => {
      els.srAnnouncer.textContent = message;
    });
  }

  function showToast(message, onUndo) {
    window.clearTimeout(toastTimer);
    els.toastMessage.textContent = message;
    undoHandler = typeof onUndo === "function" ? onUndo : null;
    els.toastUndoBtn.hidden = !undoHandler;
    els.toast.hidden = false;
    toastTimer = window.setTimeout(() => {
      els.toast.hidden = true;
      undoHandler = null;
    }, 5500);
  }

  function hideToast() {
    window.clearTimeout(toastTimer);
    els.toast.hidden = true;
    undoHandler = null;
  }

  function validateHabitName(name, ignoreId) {
    const trimmed = name.trim();
    if (!trimmed) {
      return "Enter a habit name to continue.";
    }
    if (trimmed.length > 80) {
      return "Keep habit names under 80 characters.";
    }
    const lower = trimmed.toLowerCase();
    const duplicate = state.habits.some((h) => !h.archived && h.id !== ignoreId && h.name.toLowerCase() === lower);
    if (duplicate) {
      return "You already have an active habit with that name.";
    }
    return "";
  }

  function addHabit(name, category, note) {
    const error = validateHabitName(name, null);
    if (error) {
      els.habitFormError.textContent = error;
      els.habitName.focus();
      return false;
    }
    const habit = {
      id: generateId(),
      name: name.trim(),
      category: CATEGORIES.includes(category) ? category : "General",
      note: (note || "").trim().slice(0, 120),
      createdAt: todayKey,
      createdOrder: Date.now(),
      archived: false,
      dates: []
    };
    state.habits.push(habit);
    if (state.prefs.filter === "done" || state.prefs.filter === "archived") {
      state.prefs.filter = "all";
    }
    if (state.prefs.category !== "all" && state.prefs.category !== habit.category) {
      state.prefs.category = "all";
    }
    els.habitFormError.textContent = "";
    saveState();
    render();
    announce("Added habit " + habit.name + ".");
    return true;
  }

  function toggleHabitToday(habitId) {
    const habit = state.habits.find((h) => h.id === habitId);
    if (!habit || habit.archived) {
      return;
    }
    const idx = habit.dates.indexOf(todayKey);
    let checkedNow = false;
    if (idx >= 0) {
      habit.dates.splice(idx, 1);
    } else {
      habit.dates.push(todayKey);
      habit.dates.sort();
      checkedNow = true;
    }
    saveState();
    render();
    const stats = computeStreaks(habit.dates, todayKey);
    const dayWord = stats.current === 1 ? "day" : "days";
    announce(
      (checkedNow ? "Checked off " : "Unchecked ") +
      habit.name +
      " for today. Current streak: " +
      stats.current +
      " " +
      dayWord +
      "."
    );
    const btn = els.habitList.querySelector('button[data-check-id="' + habitId + '"]');
    if (btn) {
      btn.focus();
    }
  }

  function deleteHabit(habitId) {
    const idx = state.habits.findIndex((h) => h.id === habitId);
    if (idx < 0) {
      return;
    }
    const removed = state.habits.splice(idx, 1)[0];
    saveState();
    render();
    showToast("Removed " + removed.name, () => {
      state.habits.splice(Math.min(idx, state.habits.length), 0, removed);
      saveState();
      render();
      announce("Restored " + removed.name + ".");
    });
  }

  function toggleArchiveHabit(habitId) {
    const habit = state.habits.find((h) => h.id === habitId);
    if (!habit) {
      return;
    }
    const prev = habit.archived;
    habit.archived = !prev;
    if (habit.archived && state.prefs.filter === "all") {
      // stay on all view so archived item moves out cleanly
    } else if (!habit.archived && state.prefs.filter === "archived") {
      const remainingArchived = state.habits.some((h) => h.archived);
      if (!remainingArchived) {
        state.prefs.filter = "all";
      }
    }
    saveState();
    render();
    showToast(habit.archived ? "Archived " + habit.name : "Restored " + habit.name, () => {
      habit.archived = prev;
      saveState();
      render();
    });
  }

  function openEditDialog(habitId) {
    const habit = state.habits.find((h) => h.id === habitId);
    if (!habit) {
      return;
    }
    const stats = computeStreaks(habit.dates, todayKey);
    els.editId.value = habit.id;
    els.editName.value = habit.name;
    els.editCategory.value = habit.category;
    els.editNote.value = habit.note;
    els.editFormError.textContent = "";
    els.editStatCurrent.textContent = stats.current + "d";
    els.editStatBest.textContent = stats.best + "d";
    els.editStatTotal.textContent = String(stats.total);
    els.editStatSince.textContent = formatShortDate(habit.createdAt);
    els.editArchiveBtn.textContent = habit.archived ? "Restore" : "Archive";
    els.editDialog.showModal();
    els.editName.focus();
  }

  function renderStarterChips() {
    els.starterChips.textContent = "";
    STARTERS.forEach((starter) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "chip-btn";
      btn.textContent = "+ " + starter.name;
      btn.addEventListener("click", () => {
        addHabit(starter.name, starter.category, starter.note);
      });
      els.starterChips.appendChild(btn);
    });
  }

  function createCheckIcon() {
    const ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns, "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("width", "22");
    svg.setAttribute("height", "22");
    svg.setAttribute("aria-hidden", "true");
    const path = document.createElementNS(ns, "path");
    path.setAttribute("d", "M5 12.5L10 17.5L19 7.5");
    path.setAttribute("fill", "none");
    path.setAttribute("stroke", "currentColor");
    path.setAttribute("stroke-width", "2.8");
    path.setAttribute("stroke-linecap", "round");
    path.setAttribute("stroke-linejoin", "round");
    svg.appendChild(path);
    return svg;
  }

  function createFlameIcon() {
    const ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns, "svg");
    svg.setAttribute("viewBox", "0 0 20 20");
    svg.setAttribute("width", "14");
    svg.setAttribute("height", "14");
    svg.setAttribute("aria-hidden", "true");
    const path = document.createElementNS(ns, "path");
    path.setAttribute("d", "M10.8 2.2c.4 2.4-1.2 3.8-2.2 5.1-.9 1.1-1.6 2.1-1.6 3.5 0 1.7 1.3 3 3 3s3-1.3 3-3c0-.9-.4-1.8-.9-2.5 1.9 1 3.4 2.9 3.4 5.2 0 2.9-2.4 5.3-5.5 5.3S4.5 16.4 4.5 13.5c0-2.6 1.5-4.7 3.1-6.5 1.3-1.4 2.6-2.7 3.2-4.8z");
    path.setAttribute("fill", "currentColor");
    svg.appendChild(path);
    return svg;
  }

  function createHabitCard(habit, stats) {
    const li = document.createElement("li");
    li.className = "habit-card" + (stats.doneToday ? " is-done" : "") + (habit.archived ? " is-archived" : "");

    const mainRow = document.createElement("div");
    mainRow.className = "habit-main";

    const checkBtn = document.createElement("button");
    checkBtn.type = "button";
    checkBtn.className = "check-btn";
    checkBtn.setAttribute("data-check-id", habit.id);
    checkBtn.setAttribute("aria-pressed", stats.doneToday ? "true" : "false");
    checkBtn.disabled = habit.archived;
    checkBtn.setAttribute(
      "aria-label",
      habit.archived
        ? habit.name + " is archived"
        : (stats.doneToday ? "Uncheck " : "Mark ") + habit.name + (stats.doneToday ? " for today" : " done for today")
    );
    checkBtn.appendChild(createCheckIcon());
    checkBtn.addEventListener("click", () => toggleHabitToday(habit.id));

    const info = document.createElement("div");
    info.className = "habit-info";

    const titleRow = document.createElement("div");
    titleRow.className = "habit-title-row";

    const title = document.createElement("h3");
    title.className = "habit-name";
    title.textContent = habit.name;
    titleRow.appendChild(title);

    if (habit.category && habit.category !== "General") {
      const cat = document.createElement("span");
      cat.className = "category-tag";
      cat.textContent = habit.category;
      titleRow.appendChild(cat);
    }
    info.appendChild(titleRow);

    if (habit.note) {
      const note = document.createElement("p");
      note.className = "habit-note";
      note.textContent = habit.note;
      info.appendChild(note);
    }

    const streakBlock = document.createElement("div");
    streakBlock.className = "streak-block";

    const badge = document.createElement("span");
    badge.className = "streak-badge" + (stats.current > 0 ? " is-active" : "") + (stats.atRisk ? " is-due" : "");
    badge.title = stats.atRisk
      ? "Current streak: " + stats.current + " days. Tick today to extend it."
      : "Current streak: " + stats.current + (stats.current === 1 ? " day" : " days");
    if (stats.current > 0) {
      badge.appendChild(createFlameIcon());
    }
    const streakText = document.createElement("span");
    streakText.textContent = stats.current + (stats.current === 1 ? " day" : " days");
    badge.appendChild(streakText);
    streakBlock.appendChild(badge);

    const meta = document.createElement("span");
    meta.className = "streak-meta";
    if (stats.atRisk) {
      meta.textContent = "Due today";
    } else if (stats.best > 0) {
      meta.textContent = "Best " + stats.best + "d";
    } else {
      meta.textContent = "Start today";
    }
    streakBlock.appendChild(meta);

    mainRow.appendChild(checkBtn);
    mainRow.appendChild(info);
    mainRow.appendChild(streakBlock);

    const footer = document.createElement("div");
    footer.className = "habit-footer";

    const weekStrip = document.createElement("div");
    weekStrip.className = "week-strip";
    weekStrip.setAttribute("aria-label", "Last 7 days");
    const days = getLast7Days(habit.dates, todayKey);
    days.forEach((d) => {
      const cell = document.createElement("span");
      cell.className = "day-cell" + (d.done ? " is-done" : "") + (d.isToday ? " is-today" : "");
      cell.title = d.label + ": " + (d.done ? "Done" : "Not checked");
      const letter = document.createElement("span");
      letter.className = "day-letter";
      letter.textContent = d.letter;
      const dot = document.createElement("span");
      dot.className = "day-dot";
      cell.appendChild(letter);
      cell.appendChild(dot);
      weekStrip.appendChild(cell);
    });

    const actions = document.createElement("div");
    actions.className = "habit-actions";

    const editBtn = document.createElement("button");
    editBtn.type = "button";
    editBtn.className = "row-btn";
    editBtn.textContent = "Edit";
    editBtn.setAttribute("aria-label", "Edit " + habit.name);
    editBtn.addEventListener("click", () => openEditDialog(habit.id));

    const delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.className = "row-btn row-btn-danger";
    delBtn.textContent = "Delete";
    delBtn.setAttribute("aria-label", "Delete " + habit.name);
    delBtn.addEventListener("click", () => deleteHabit(habit.id));

    actions.appendChild(editBtn);
    actions.appendChild(delBtn);

    footer.appendChild(weekStrip);
    footer.appendChild(actions);

    li.appendChild(mainRow);
    li.appendChild(footer);
    return li;
  }

  function getFilteredSorted(enriched) {
    const filter = state.prefs.filter;
    const category = state.prefs.category;
    const query = state.prefs.search.trim().toLowerCase();

    const filtered = enriched.filter(({ habit, stats }) => {
      if (filter === "archived") {
        if (!habit.archived) return false;
      } else {
        if (habit.archived) return false;
        if (filter === "remaining" && stats.doneToday) return false;
        if (filter === "done" && !stats.doneToday) return false;
      }
      if (category !== "all" && habit.category !== category) {
        return false;
      }
      if (query) {
        const hay = (habit.name + " " + habit.note + " " + habit.category).toLowerCase();
        if (!hay.includes(query)) return false;
      }
      return true;
    });

    const sort = state.prefs.sort;
    filtered.sort((a, b) => {
      if (sort === "streak-desc") {
        if (b.stats.current !== a.stats.current) return b.stats.current - a.stats.current;
        if (b.stats.best !== a.stats.best) return b.stats.best - a.stats.best;
        return a.habit.name.localeCompare(b.habit.name);
      }
      if (sort === "status") {
        if (a.stats.doneToday !== b.stats.doneToday) return a.stats.doneToday ? 1 : -1;
        if (b.stats.current !== a.stats.current) return b.stats.current - a.stats.current;
        return a.habit.createdOrder - b.habit.createdOrder;
      }
      if (sort === "name-asc") {
        return a.habit.name.localeCompare(b.habit.name);
      }
      if (sort === "created-desc") {
        return b.habit.createdOrder - a.habit.createdOrder;
      }
      return a.habit.createdOrder - b.habit.createdOrder;
    });

    return filtered;
  }

  function render() {
    els.todayDate.textContent = formatReadableDate(todayKey);
    els.storageBanner.hidden = storageAvailable;

    const enriched = state.habits.map((habit) => ({
      habit,
      stats: computeStreaks(habit.dates, todayKey)
    }));

    const active = enriched.filter((item) => !item.habit.archived);
    const archived = enriched.filter((item) => item.habit.archived);
    const doneCount = active.filter((item) => item.stats.doneToday).length;
    const remainingCount = active.length - doneCount;

    if (state.prefs.filter === "archived" && archived.length === 0) {
      state.prefs.filter = "all";
    }

    const hasAnyHabits = state.habits.length > 0;
    els.emptyFirstRun.hidden = hasAnyHabits;
    els.toolbarSection.hidden = !hasAnyHabits;
    els.summarySection.hidden = active.length === 0;

    if (active.length > 0) {
      const pct = Math.round((doneCount / active.length) * 100);
      const activeStreaks = active.filter((item) => item.stats.current > 0).length;
      const bestCurrent = active.reduce((max, item) => Math.max(max, item.stats.current), 0);
      const totalTicks = active.reduce((sum, item) => sum + item.stats.total, 0);

      els.summaryRatio.textContent = doneCount + " / " + active.length;
      els.summaryProgressbar.setAttribute("aria-valuenow", String(pct));
      els.summaryProgressFill.style.width = pct + "%";
      els.statActiveStreaks.textContent = String(activeStreaks);
      els.statBestCurrent.textContent = bestCurrent + "d";
      els.statTotalTicks.textContent = String(totalTicks);

      if (doneCount === active.length) {
        els.summarySubtitle.textContent = "All habits checked off for today.";
      } else if (doneCount === 0) {
        els.summarySubtitle.textContent = "Start today by ticking your first habit.";
      } else {
        const leftWord = remainingCount === 1 ? "habit" : "habits";
        els.summarySubtitle.textContent = remainingCount + " " + leftWord + " remaining today.";
      }
    }

    if (hasAnyHabits) {
      const counts = {
        all: active.length,
        remaining: remainingCount,
        done: doneCount,
        archived: archived.length
      };
      els.filterTabs.forEach((tab) => {
        const key = tab.getAttribute("data-filter");
        tab.setAttribute("aria-pressed", state.prefs.filter === key ? "true" : "false");
        if (key === "archived") {
          tab.hidden = archived.length === 0;
        }
        const countEl = tab.querySelector(".tab-count");
        if (countEl) {
          countEl.textContent = String(counts[key] || 0);
        }
      });
      els.searchInput.value = state.prefs.search;
      els.categoryFilter.value = state.prefs.category;
      els.sortSelect.value = state.prefs.sort;
    }

    els.habitList.textContent = "";
    if (!hasAnyHabits) {
      els.emptyFiltered.hidden = true;
      return;
    }

    const visible = getFilteredSorted(enriched);
    if (visible.length === 0) {
      els.emptyFiltered.hidden = false;
      if (state.prefs.filter === "remaining" && active.length > 0 && remainingCount === 0 && !state.prefs.search && state.prefs.category === "all") {
        els.emptyFilteredTitle.textContent = "All done for today";
        els.emptyFilteredDesc.textContent = "Every active habit has been checked off today. Come back tomorrow to keep your streaks going.";
      } else if (state.prefs.filter === "done" && doneCount === 0 && !state.prefs.search && state.prefs.category === "all") {
        els.emptyFilteredTitle.textContent = "Nothing checked off yet today";
        els.emptyFilteredDesc.textContent = "Switch back to All or Remaining to tick your first habit for today.";
      } else if (active.length === 0 && archived.length > 0 && state.prefs.filter !== "archived") {
        els.emptyFilteredTitle.textContent = "All habits are archived";
        els.emptyFilteredDesc.textContent = "Add a new habit above or open the Archived tab to restore an existing one.";
      } else {
        els.emptyFilteredTitle.textContent = "No habits match these filters";
        els.emptyFilteredDesc.textContent = "Try clearing the search text or showing all categories.";
      }
      return;
    }

    els.emptyFiltered.hidden = true;
    const frag = document.createDocumentFragment();
    visible.forEach(({ habit, stats }) => {
      frag.appendChild(createHabitCard(habit, stats));
    });
    els.habitList.appendChild(frag);
  }

  function exportBackup() {
    const payload = {
      app: "Streakkeeper",
      version: 1,
      exportedAt: new Date().toISOString(),
      habits: state.habits
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "streakkeeper-backup-" + todayKey + ".json";
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    els.dataFeedback.textContent = "";
    showToast("Exported " + state.habits.length + " habits");
  }

  function handleImportFile(file) {
    if (!file) {
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || ""));
        const list = Array.isArray(parsed) ? parsed : (parsed && Array.isArray(parsed.habits) ? parsed.habits : null);
        if (!list) {
          els.dataFeedback.textContent = "This file does not look like a Streakkeeper backup.";
          return;
        }
        const imported = list.map(sanitizeHabit).filter(Boolean);
        if (list.length > 0 && imported.length === 0) {
          els.dataFeedback.textContent = "No valid habits were found in this file.";
          return;
        }
        const previousHabits = state.habits.map((h) => ({ ...h, dates: h.dates.slice() }));
        state.habits = imported;
        state.prefs.filter = "all";
        state.prefs.category = "all";
        state.prefs.search = "";
        els.dataFeedback.textContent = "";
        saveState();
        els.dataDialog.close();
        render();
        showToast("Imported " + imported.length + (imported.length === 1 ? " habit" : " habits"), () => {
          state.habits = previousHabits;
          saveState();
          render();
        });
      } catch (_err) {
        els.dataFeedback.textContent = "Could not read that JSON file. Check that it is valid JSON.";
      }
    };
    reader.onerror = () => {
      els.dataFeedback.textContent = "Unable to read the selected file.";
    };
    reader.readAsText(file);
  }

  function resetClearArm() {
    clearArmed = false;
    window.clearTimeout(clearArmTimer);
    els.clearAllBtn.textContent = "Clear data";
  }

  function checkDayRollover() {
    const fresh = getTodayKey();
    if (fresh !== todayKey) {
      todayKey = fresh;
      render();
    }
  }

  function bindEvents() {
    els.habitForm.addEventListener("submit", (e) => {
      e.preventDefault();
      if (addHabit(els.habitName.value, els.habitCategory.value, els.habitNote.value)) {
        els.habitName.value = "";
        els.habitNote.value = "";
        els.habitName.focus();
      }
    });

    els.habitName.addEventListener("input", () => {
      if (els.habitFormError.textContent) {
        els.habitFormError.textContent = "";
      }
    });

    els.startFocusBtn.addEventListener("click", () => {
      els.habitName.focus();
      els.habitName.scrollIntoView({ behavior: "smooth", block: "center" });
    });

    els.filterTabs.forEach((tab) => {
      tab.addEventListener("click", () => {
        state.prefs.filter = tab.getAttribute("data-filter");
        saveState();
        render();
      });
    });

    els.searchInput.addEventListener("input", () => {
      state.prefs.search = els.searchInput.value;
      saveState();
      render();
    });

    els.categoryFilter.addEventListener("change", () => {
      state.prefs.category = els.categoryFilter.value;
      saveState();
      render();
    });

    els.sortSelect.addEventListener("change", () => {
      state.prefs.sort = els.sortSelect.value;
      saveState();
      render();
    });

    els.resetFiltersBtn.addEventListener("click", () => {
      state.prefs.filter = "all";
      state.prefs.category = "all";
      state.prefs.search = "";
      saveState();
      render();
    });

    els.themeToggle.addEventListener("click", () => {
      const prefersDark = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
      const currentlyDark = state.prefs.theme === "dark" || (state.prefs.theme === "system" && prefersDark);
      state.prefs.theme = currentlyDark ? "light" : "dark";
      applyTheme();
      saveState();
    });

    els.editForm.addEventListener("submit", (e) => {
      e.preventDefault();
      const id = els.editId.value;
      const habit = state.habits.find((h) => h.id === id);
      if (!habit) {
        els.editDialog.close();
        return;
      }
      const err = validateHabitName(els.editName.value, id);
      if (err) {
        els.editFormError.textContent = err;
        els.editName.focus();
        return;
      }
      habit.name = els.editName.value.trim();
      habit.category = CATEGORIES.includes(els.editCategory.value) ? els.editCategory.value : "General";
      habit.note = els.editNote.value.trim().slice(0, 120);
      saveState();
      els.editDialog.close();
      render();
      showToast("Saved changes to " + habit.name);
    });

    els.editName.addEventListener("input", () => {
      if (els.editFormError.textContent) {
        els.editFormError.textContent = "";
      }
    });

    els.editArchiveBtn.addEventListener("click", () => {
      const id = els.editId.value;
      els.editDialog.close();
      toggleArchiveHabit(id);
    });

    els.dataOpenBtn.addEventListener("click", () => {
      els.dataFeedback.textContent = "";
      resetClearArm();
      els.dataDialog.showModal();
    });

    els.exportBtn.addEventListener("click", exportBackup);

    els.importFile.addEventListener("change", () => {
      const file = els.importFile.files && els.importFile.files[0];
      handleImportFile(file);
      els.importFile.value = "";
    });

    els.clearAllBtn.addEventListener("click", () => {
      if (state.habits.length === 0) {
        els.dataFeedback.textContent = "There are no habits to clear.";
        return;
      }
      if (!clearArmed) {
        clearArmed = true;
        els.clearAllBtn.textContent = "Confirm erase";
        els.dataFeedback.textContent = "Click Confirm erase within 5 seconds to remove all habits.";
        clearArmTimer = window.setTimeout(() => {
          resetClearArm();
          els.dataFeedback.textContent = "";
        }, 5000);
        return;
      }
      const previousHabits = state.habits.map((h) => ({ ...h, dates: h.dates.slice() }));
      resetClearArm();
      state.habits = [];
      state.prefs.filter = "all";
      state.prefs.category = "all";
      state.prefs.search = "";
      els.dataFeedback.textContent = "";
      saveState();
      els.dataDialog.close();
      render();
      showToast("Cleared all habits", () => {
        state.habits = previousHabits;
        saveState();
        render();
      });
    });

    document.querySelectorAll("[data-close-dialog]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const dialog = btn.closest("dialog");
        if (dialog) dialog.close();
      });
    });

    [els.editDialog, els.dataDialog].forEach((dialog) => {
      dialog.addEventListener("click", (e) => {
        if (e.target === dialog) {
          dialog.close();
        }
      });
    });

    els.toastUndoBtn.addEventListener("click", () => {
      if (undoHandler) {
        const fn = undoHandler;
        hideToast();
        fn();
      }
    });

    document.addEventListener("keydown", (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) {
        return;
      }
      if (els.editDialog.open || els.dataDialog.open) {
        return;
      }
      const tag = document.activeElement ? document.activeElement.tagName : "";
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") {
        return;
      }
      if (e.key === "n" || e.key === "N") {
        e.preventDefault();
        els.habitName.focus();
      } else if (e.key === "/" && !els.toolbarSection.hidden) {
        e.preventDefault();
        els.searchInput.focus();
      }
    });

    window.addEventListener("focus", checkDayRollover);
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) {
        checkDayRollover();
      }
    });
    window.setInterval(checkDayRollover, 30000);
  }

  applyTheme();
  renderStarterChips();
  bindEvents();
  render();
})();
