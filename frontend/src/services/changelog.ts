import source from "../../../CHANGELOG.md?raw";

export interface Release {
  version: string;
  date: string;
  /** Text before the first group. */
  summary: string[];
  groups: { title: string; items: string[] }[];
}

/** Reads the "## version - date" sections of CHANGELOG.md, newest first. */
function parse(markdown: string): Release[] {
  const releases: Release[] = [];
  for (const line of markdown.split(/\r?\n/)) {
    const heading = line.match(/^## (\S+) - (\S+)$/);
    if (heading) {
      const [year, month, day] = heading[2].split("-");
      releases.push({ version: heading[1], date: `${day}/${month}/${year}`, summary: [], groups: [] });
      continue;
    }
    const release = releases.at(-1);
    if (!release || !line.trim()) continue;
    if (line.startsWith("### ")) release.groups.push({ title: line.slice(4), items: [] });
    else if (line.startsWith("- ")) release.groups.at(-1)?.items.push(line.slice(2));
    else release.summary.push(line);
  }
  return releases;
}

export const releases = parse(source);
