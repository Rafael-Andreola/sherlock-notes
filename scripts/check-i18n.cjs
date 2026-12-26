// Fails the build when Portuguese or English is incomplete, the code asks for a key that does not exist,
// a backend error has no translation or a screen has text written straight into it.
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8").replace(/\r\n/g, "\n");
const list = (dir, extension) => fs.readdirSync(path.join(root, dir), { recursive: true })
  .filter((file) => extension.test(file))
  .map((file) => path.join(dir, file).replace(/\\/g, "/"));

const problems = [];
const flatten = (tree, prefix = "") => Object.entries(tree).flatMap(([key, value]) =>
  typeof value === "string" ? [[prefix + key, value]] : flatten(value, `${prefix}${key}.`));
const names = (text) => [...new Set(text.match(/\{\w+\}/g) ?? [])].sort().join(" ");

// Portuguese and English have every key. Another language may miss some, which are shown in English.
// What a language does have uses the keys and {names} of Portuguese.
const COMPLETE = new Set(["pt-BR.json", "en-US.json"]);
const LOCALES = "frontend/src/locales";
const reference = new Map(flatten(JSON.parse(read(`${LOCALES}/pt-BR.json`))));
for (const file of list(LOCALES, /\.json$/)) {
  const messages = new Map(flatten(JSON.parse(read(file))));
  for (const [key, text] of reference) {
    if (!messages.has(key)) {
      if (COMPLETE.has(path.basename(file))) problems.push(`${file}: falta "${key}"`);
    } else if (names(messages.get(key)) !== names(text)) problems.push(`${file}: "${key}" precisa dos mesmos {nomes} que o português`);
  }
  for (const key of messages.keys()) if (!reference.has(key)) problems.push(`${file}: "${key}" não existe em pt-BR.json`);
}

// The keys of the code exist. Vue files are not type checked, so this is what covers them.
const sources = list("frontend/src", /\.(ts|vue)$/);
for (const file of sources) {
  for (const [, key] of read(file).matchAll(/(?<![\w.])(?:t|msg)\(\s*["']([^"'\n]*)["']/g)) {
    if (!reference.has(key)) problems.push(`${file}: chave desconhecida "${key}"`);
  }
}
const code = sources.map(read).join("\n");
for (const key of reference.keys()) {
  if (key !== "languageName" && !code.includes(`"${key}"`) && !code.includes(`'${key}'`)) problems.push(`Chave sem uso: "${key}"`);
}

// Each error text of the backend is in the table that translates it.
const table = read("frontend/src/services/backend-messages.ts");
for (const file of list("backend/app", /\.py$/)) {
  for (const [, message] of read(file).matchAll(/(?:detail=|InvalidBackup\(|ValueError\()"([^"]* [^"]*)"/g)) {
    if (!table.includes(`"${message}"`)) problems.push(`${file}: "${message}" falta em services/backend-messages.ts`);
  }
}

// Text written straight into a screen would stay the same in every language.
const SAME_IN_EVERY_LANGUAGE = new Set(["Sherlock Notes", "GitHub", "Ctrl+F", "Ctrl+Alt+S", "Ctrl ↵"]);
for (const file of sources.filter((name) => name.endsWith(".vue"))) {
  const source = read(file);
  const template = source.slice(source.indexOf("<template>"));
  // What is left between comments, {{ expressions }} and tags, split in one pass, is the written text.
  const pieces = template.split(/<!--[\s\S]*?-->|\{\{[\s\S]*?\}\}|<[\w/!](?:"[^"]*"|'[^']*'|[^<>"'])*>/);
  const attributes = [...template.matchAll(/(?<![:\w@-])(?:title|placeholder|alt|aria-label)="([^"]*)"/g)].map((match) => match[1]);
  const text = pieces.flatMap((piece) => piece.split("\n"));
  for (const found of [...attributes, ...text].map((value) => value.trim())) {
    if (/\p{L}{2}/u.test(found) && !SAME_IN_EVERY_LANGUAGE.has(found)) problems.push(`${file}: texto fora de t(): "${found}"`);
  }
}

for (const problem of problems) console.error(problem);
if (problems.length) process.exit(1);
