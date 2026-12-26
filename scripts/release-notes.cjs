// Prints the notes of a GitHub release: the version's section of CHANGELOG.md, then the install instructions.
// Fails when the tag, package.json and the changelog do not agree on the version.
const { readFileSync } = require("node:fs");
const { join } = require("node:path");

const read = (file) => readFileSync(join(__dirname, "..", file), "utf8").replace(/\r/g, "");
const fail = (message) => {
  console.error(message);
  process.exit(1);
};

const version = (process.argv[2] ?? "").replace(/^v/, "");
const appVersion = JSON.parse(read("package.json")).version;
if (version !== appVersion) fail(`A tag é da versão ${version}, mas o package.json está na ${appVersion}.`);

const section = read("CHANGELOG.md").split(/^## /m).find((part) => part.startsWith(`${version} - `));
if (!section) fail(`O CHANGELOG.md não tem a seção da versão ${version}.`);

const changes = section.slice(section.indexOf("\n") + 1).trim();
process.stdout.write(`## Novidades\n\n${changes}\n\n${read("docs/releases/notes.md")}`);
