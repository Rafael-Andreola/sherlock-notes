// The inbox of captures: what the global shortcut took from the clipboard, waiting for a place on a board.
// It belongs to the app, not to a case, so it works with any case open or none.
const { randomBytes } = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");

const MAX_TEXT = 5000;

/**
 * A capture that was placed on a board stays in the file, marked, so that undoing the placement
 * brings it back. The marked ones are dropped the next time the app starts.
 */
function createInbox(dir) {
  const indexFile = path.join(dir, "index.json");
  const settingsFile = path.join(dir, "settings.json");

  /** Capture is on unless the user turned it off. */
  function isEnabled() {
    try {
      return JSON.parse(fs.readFileSync(settingsFile, "utf8")).enabled !== false;
    } catch {
      return true;
    }
  }

  function setEnabled(enabled) {
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(settingsFile, JSON.stringify({ enabled }));
  }

  function read() {
    try {
      const items = JSON.parse(fs.readFileSync(indexFile, "utf8"));
      return Array.isArray(items) ? items : [];
    } catch (error) {
      if (error.code === "ENOENT") return [];
      // Kept aside, so a damaged list is not overwritten by the next capture.
      fs.renameSync(indexFile, `${indexFile}.${Date.now()}.bad`);
      return [];
    }
  }

  function write(items) {
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(`${indexFile}.part`, JSON.stringify(items, null, 2));
    fs.renameSync(`${indexFile}.part`, indexFile);
  }

  function deleteImage(item) {
    if (item.file) fs.rmSync(path.join(dir, path.basename(item.file)), { force: true });
  }

  function purge() {
    const items = read();
    items.filter((item) => item.placed).forEach(deleteImage);
    if (items.some((item) => item.placed)) write(items.filter((item) => !item.placed));
  }

  /** `content` is `{ text }` or `{ image: Buffer, extension, mime, name }`. */
  function add(content) {
    const items = read();
    const last = items.filter((item) => !item.placed).at(-1);
    const text = content.text?.slice(0, MAX_TEXT);
    // The shortcut pressed twice on the same copy adds it once.
    const repeated = last && (content.image
      ? last.file && content.image.equals(fs.readFileSync(path.join(dir, last.file)))
      : last.text === text);
    if (repeated) return null;

    const item = { id: randomBytes(9).toString("base64url"), createdAt: new Date().toISOString() };
    if (content.image) {
      fs.mkdirSync(dir, { recursive: true });
      Object.assign(item, { kind: "image", file: `${item.id}.${content.extension}`, mime: content.mime, name: content.name });
      fs.writeFileSync(path.join(dir, item.file), content.image);
    } else {
      Object.assign(item, { kind: "text", text });
    }
    write([...items, item]);
    return item;
  }

  /** The waiting captures, newest first, with images as data URLs. */
  function list() {
    return read().filter((item) => !item.placed).reverse().flatMap(({ id, kind, createdAt, text, file, mime, name }) => {
      if (kind === "text") return [{ id, kind, createdAt, text }];
      try {
        const src = `data:${mime};base64,${fs.readFileSync(path.join(dir, file)).toString("base64")}`;
        return [{ id, kind, createdAt, src, name }];
      } catch {
        return []; // The file was removed by hand.
      }
    });
  }

  function setPlaced(id, placed) {
    write(read().map((item) => (item.id === id ? { ...item, placed } : item)));
  }

  function remove(id) {
    const items = read();
    items.filter((item) => item.id === id).forEach(deleteImage);
    write(items.filter((item) => item.id !== id));
  }

  return { add, list, setPlaced, remove, purge, isEnabled, setEnabled };
}

module.exports = { createInbox };
