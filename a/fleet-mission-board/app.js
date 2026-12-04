const STORE_KEY = "fleet-mission-board.v1";
const MAX_MISSIONS = 60;

const SEED = [
  { title: "Attention bell for blocked tools", repo: "agentos-studio", status: "queued", ageHours: 1 },
  { title: "Public APIs catalog cache", repo: "agentos-studio", status: "running", ageHours: 4 },
  { title: "Skills discover storefront", repo: "agentos-studio", status: "shipped", ageHours: 26 },
  { title: "Programs ledger export", repo: "agentos-studio", status: "shipped", ageHours: 50 },
  { title: "Point the Pages site at the demo repo", repo: "agentos-artifacts", status: "queued", ageHours: 9 },
];

const STATUSES = ["queued", "running", "shipped"];
const NEXT = { queued: "running", running: "shipped", shipped: "queued" };
const ACTION = { queued: "Start", running: "Ship", shipped: "Reopen" };
const EMPTY_TEXT = {
  queued: "Nothing waiting. Add the next move above.",
  running: "Nothing in flight right now.",
  shipped: "Shipped work lands here.",
};

const board = document.getElementById("board");
const form = document.getElementById("add-form");
const titleInput = document.getElementById("mission-title");
const repoInput = document.getElementById("mission-repo");
const live = document.getElementById("live");
const reset = document.getElementById("reset");

let state = load();
let draggingId = null;

function seedMissions() {
  const now = Date.now();
  return SEED.map((mission, index) => ({
    id: `seed-${index}-${now}`,
    title: mission.title,
    repo: mission.repo,
    status: mission.status,
    createdAt: now - mission.ageHours * 3_600_000,
  }));
}

function load() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (!raw) {
      return { missions: seedMissions(), accent: "emerald", filter: "all" };
    }
    const parsed = JSON.parse(raw);
    const missions = Array.isArray(parsed.missions)
      ? parsed.missions.filter(
          (m) =>
            m &&
            typeof m.id === "string" &&
            typeof m.title === "string" &&
            STATUSES.includes(m.status) &&
            Number.isFinite(m.createdAt),
        )
      : [];
    const accent = ["emerald", "sky", "violet", "amber"].includes(parsed.accent)
      ? parsed.accent
      : "emerald";
    const filter = ["all", ...STATUSES].includes(parsed.filter) ? parsed.filter : "all";
    return { missions, accent, filter };
  } catch {
    return { missions: seedMissions(), accent: "emerald", filter: "all" };
  }
}

function save() {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(state));
  } catch {
    announce("This browser refused to save, so changes last until reload.");
  }
}

function announce(text) {
  live.textContent = text;
}

function ageOf(createdAt) {
  const hours = Math.max(0, (Date.now() - createdAt) / 3_600_000);
  if (hours < 1) return "just now";
  if (hours < 24) return `${Math.floor(hours)}h in play`;
  return `${Math.floor(hours / 24)}d in play`;
}

function countFor(status) {
  return state.missions.filter((mission) => mission.status === status).length;
}

function render() {
  document.documentElement.dataset.accent = state.accent;

  for (const status of STATUSES) {
    const cards = board.querySelector(`.cards[data-drop="${status}"]`);
    cards.textContent = "";

    const visible = state.missions
      .filter((mission) => mission.status === status)
      .filter((mission) => state.filter === "all" || state.filter === status);

    for (const mission of visible) {
      cards.append(cardFor(mission));
    }

    if (visible.length === 0) {
      const empty = document.createElement("p");
      empty.className = "empty";
      empty.textContent = EMPTY_TEXT[status];
      cards.append(empty);
    }

    document.getElementById(`badge-${status}`).textContent = String(countFor(status));
    document.getElementById(`count-${status}`).textContent = String(countFor(status));
  }

  const total = state.missions.length;
  const shipped = countFor("shipped");
  const rate = total === 0 ? 0 : Math.round((shipped / total) * 100);
  document.getElementById("ship-rate").textContent = `${rate}%`;
  document.getElementById("ship-fill").style.width = `${rate}%`;
  const meter = document.getElementById("ship-meter");
  meter.setAttribute("aria-valuenow", String(rate));

  for (const chip of document.querySelectorAll(".chip")) {
    const on = chip.dataset.filter === state.filter;
    chip.classList.toggle("is-on", on);
    chip.setAttribute("aria-pressed", String(on));
  }

  for (const swatch of document.querySelectorAll(".swatch")) {
    swatch.setAttribute("aria-pressed", String(swatch.dataset.accent === state.accent));
  }
}

function cardFor(mission) {
  const card = document.createElement("article");
  card.className = "card";
  card.draggable = true;
  card.dataset.id = mission.id;

  const top = document.createElement("div");
  top.className = "card-top";

  const heading = document.createElement("h3");
  heading.textContent = mission.title;
  top.append(heading);

  const remove = document.createElement("button");
  remove.type = "button";
  remove.className = "card-remove";
  remove.setAttribute("aria-label", `Remove ${mission.title}`);
  remove.textContent = "\u00d7";
  remove.addEventListener("click", () => {
    state.missions = state.missions.filter((m) => m.id !== mission.id);
    save();
    render();
    announce(`Removed ${mission.title}.`);
  });
  top.append(remove);

  card.append(top);

  if (mission.repo) {
    const repo = document.createElement("span");
    repo.className = "card-repo";
    repo.textContent = mission.repo;
    card.append(repo);
  }

  const foot = document.createElement("div");
  foot.className = "card-foot";

  const age = document.createElement("span");
  age.className = "card-age";
  age.textContent = ageOf(mission.createdAt);

  const move = document.createElement("button");
  move.type = "button";
  move.className = "move";
  move.textContent = ACTION[mission.status];
  move.addEventListener("click", () => shift(mission.id));

  foot.append(age, move);
  card.append(foot);

  card.addEventListener("dragstart", (event) => {
    draggingId = mission.id;
    card.classList.add("is-dragging");
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", mission.id);
  });
  card.addEventListener("dragend", () => {
    draggingId = null;
    card.classList.remove("is-dragging");
    for (const column of document.querySelectorAll(".column")) {
      column.classList.remove("is-target");
    }
  });

  return card;
}

function shift(id, status) {
  const mission = state.missions.find((m) => m.id === id);
  if (!mission) return;
  mission.status = status || NEXT[mission.status];
  save();
  render();
  announce(`${mission.title} moved to ${mission.status}.`);
}

form.addEventListener("submit", (event) => {
  event.preventDefault();
  const title = titleInput.value.trim();
  if (!title) {
    titleInput.focus();
    return;
  }
  if (state.missions.length >= MAX_MISSIONS) {
    announce(`The board holds ${MAX_MISSIONS} missions. Remove one first.`);
    return;
  }
  const repo = repoInput.value.trim();
  state.missions.unshift({
    id: `m-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    title,
    repo,
    status: "queued",
    createdAt: Date.now(),
  });
  form.reset();
  save();
  render();
  announce(`Queued ${title}.`);
  titleInput.focus();
});

for (const drop of document.querySelectorAll(".cards[data-drop]")) {
  const column = drop.closest(".column");
  drop.addEventListener("dragover", (event) => {
    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
    column.classList.add("is-target");
  });
  drop.addEventListener("dragleave", (event) => {
    if (!drop.contains(event.relatedTarget)) column.classList.remove("is-target");
  });
  drop.addEventListener("drop", (event) => {
    event.preventDefault();
    column.classList.remove("is-target");
    const id = draggingId || event.dataTransfer.getData("text/plain");
    shift(id, column.dataset.status);
  });
}

for (const chip of document.querySelectorAll(".chip")) {
  chip.addEventListener("click", () => {
    state.filter = chip.dataset.filter;
    save();
    render();
  });
}

for (const swatch of document.querySelectorAll(".swatch")) {
  swatch.addEventListener("click", () => {
    state.accent = swatch.dataset.accent;
    save();
    render();
    announce(`${state.accent} accent selected.`);
  });
}

reset.addEventListener("click", () => {
  state = { missions: seedMissions(), accent: state.accent, filter: "all" };
  save();
  render();
  announce("Sample board restored.");
});

render();
