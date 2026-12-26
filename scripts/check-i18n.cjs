// Fails when a message of the app has no English translation, or a translation is no longer used.
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");
const list = (dir, extension) => fs.readdirSync(path.join(root, dir), { recursive: true })
  .filter((file) => extension.test(file))
  .map((file) => path.join(dir, file));

const dictionary = "frontend/src/services/locales/en.ts";
const translated = new Set([...read(dictionary).matchAll(/^  ("(?:[^"\\]|\\.)*"): /gm)].map((match) => JSON.parse(match[1])));

const used = new Set();
const unescape = (text) => text.replace(/\\(.)/g, "$1");
for (const file of list("frontend/src", /\.(ts|vue)$/)) {
  if (path.join(root, file) === path.join(root, dictionary)) continue;
  // The calls of t and msg, and the literal strings inside a t(a ? "x" : "y") written in a template.
  for (const match of read(file).matchAll(/(?<![\w.])(?:t|msg)\(\s*(?:"((?:[^"\\]|\\.)*)"|'((?:[^'\\]|\\.)*)')/g)) {
    used.add(unescape(match[1] ?? match[2]));
  }
}
// The backend answers in Portuguese and the app translates what it shows.
const backend = new Set();
for (const file of list("backend/app", /\.py$/)) {
  for (const match of read(file).matchAll(/(?:detail=|InvalidBackup\(|ValueError\()"([^"]* [^"]*)"/g)) backend.add(match[1]);
}

const missing = [...used, ...backend].filter((message) => !translated.has(message));
// Messages picked at run time are not found above, so they only need to appear somewhere in the code.
const sources = list("frontend/src", /\.(ts|vue)$/).filter((file) => !file.endsWith("en.ts")).map(read).join("\n");
const unused = [...translated].filter((message) => !used.has(message) && !backend.has(message)
  && !sources.includes(message) && !sources.includes(message.replace(/"/g, '\\"')));

for (const message of missing) console.error(`Sem tradução para inglês: ${JSON.stringify(message)}`);
for (const message of unused) console.error(`Tradução sem uso: ${JSON.stringify(message)}`);
if (missing.length || unused.length) process.exit(1);
