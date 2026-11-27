// Lưu kho kiến thức + danh sách việc vào một file JSON (đủ cho team nhỏ).
import fs from "node:fs";
import path from "node:path";

const EMPTY = { nextItemId: 1, nextTaskId: 1, items: [], tasks: [] };

export class Store {
  constructor(file) {
    this.file = file;
    fs.mkdirSync(path.dirname(file), { recursive: true });
    this.data = fs.existsSync(file)
      ? { ...EMPTY, ...JSON.parse(fs.readFileSync(file, "utf8")) }
      : structuredClone(EMPTY);
  }

  save() {
    const tmp = `${this.file}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(this.data, null, 2));
    fs.renameSync(tmp, this.file); // ghi nguyên tử, tránh hỏng file khi tắt ngang
  }

  addItem(item) {
    const saved = { id: this.data.nextItemId++, createdAt: new Date().toISOString(), ...item };
    this.data.items.push(saved);
    this.save();
    return saved;
  }

  addTask(task) {
    const saved = {
      id: this.data.nextTaskId++,
      status: "todo",
      createdAt: new Date().toISOString(),
      ...task,
    };
    this.data.tasks.push(saved);
    this.save();
    return saved;
  }

  getTask(id) {
    return this.data.tasks.find((t) => t.id === id);
  }

  updateTask(id, patch) {
    const task = this.getTask(id);
    if (!task) return null;
    Object.assign(task, patch);
    this.save();
    return task;
  }

  openTasks(assigneeId) {
    return this.data.tasks.filter(
      (t) => t.status !== "done" && (!assigneeId || t.assigneeId === assigneeId),
    );
  }

  searchItems(keyword, limit = 5) {
    const k = keyword.toLowerCase();
    return this.data.items
      .filter((i) =>
        [i.title, i.summary, ...(i.tags ?? []), ...(i.keyPoints ?? [])]
          .join(" ")
          .toLowerCase()
          .includes(k),
      )
      .slice(-limit)
      .reverse();
  }
}
