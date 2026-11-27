const form = document.querySelector("#add");
const field = document.querySelector("#text");
const list = document.querySelector("#list");
const empty = document.querySelector("#empty");
const count = document.querySelector("#count");
const clear = document.querySelector("#clear");
const exportButton = document.querySelector("#export");
let filter = "all";
let items = AgentOS.get("items", []);

function save() {
  AgentOS.set("items", items);
}

function visible() {
  if (filter === "open") return items.filter((item) => !item.done);
  if (filter === "done") return items.filter((item) => item.done);
  return items;
}

function render() {
  list.replaceChildren();
  const rows = visible();
  rows.forEach((item) => {
    const row = document.createElement("li");
    row.className = "item" + (item.done ? " done" : "");

    const box = document.createElement("input");
    box.type = "checkbox";
    box.checked = item.done;
    box.setAttribute("aria-label", item.text);
    box.addEventListener("change", () => {
      item.done = box.checked;
      save();
      render();
    });

    const label = document.createElement("span");
    label.className = "label";
    label.textContent = item.text;

    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "remove";
    remove.textContent = "x";
    remove.setAttribute("aria-label", "Delete " + item.text);
    remove.addEventListener("click", () => {
      items = items.filter((row) => row.id !== item.id);
      save();
      render();
    });

    row.append(box, label, remove);
    list.append(row);
  });
  empty.classList.toggle("hide", rows.length > 0);
  const openCount = items.filter((item) => !item.done).length;
  count.textContent = items.length === 0 ? "" : openCount + " open / " + items.length + " total";
  clear.classList.toggle("hide", !items.some((item) => item.done));
}

form.addEventListener("submit", (event) => {
  event.preventDefault();
  const text = field.value.trim();
  if (!text) return;
  items.unshift({ id: String(Date.now()), text: text, done: false });
  field.value = "";
  save();
  render();
  field.focus();
});

document.querySelectorAll(".filter").forEach((button) => {
  button.addEventListener("click", () => {
    filter = button.dataset.filter;
    document.querySelectorAll(".filter").forEach((b) => b.classList.toggle("on", b === button));
    render();
  });
});

clear.addEventListener("click", () => {
  items = items.filter((item) => !item.done);
  save();
  render();
});

exportButton.addEventListener("click", () => {
  AgentOS.download("todo-data.json", AgentOS.exportData());
});

render();
