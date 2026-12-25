import fs from "node:fs";
import path from "node:path";
import { checkWithModel, decide, type Scores } from "@/lib/photos/check";
import { cleanPhoto } from "@/lib/photos/image";

/**
 * What the photo check says about a folder of pictures, one subfolder per kind: `pnpm photos:measure <folder>`.
 * Use safe or openly licensed pictures only. docs/foto.md has the last results.
 */
const folder = process.argv[2];
if (!folder) throw new Error("Usage: pnpm photos:measure <folder with one subfolder per kind>");

const all: { kind: string; file: string; scores: Scores; result: string }[] = [];
let ms = 0;
for (const kind of fs.readdirSync(folder, { withFileTypes: true }).filter((d) => d.isDirectory())) {
  for (const file of fs.readdirSync(path.join(folder, kind.name))) {
    try {
      const { full } = await cleanPhoto(fs.readFileSync(path.join(folder, kind.name, file)));
      const start = performance.now();
      const scores = await checkWithModel(full);
      ms += performance.now() - start;
      all.push({ kind: kind.name, file, scores, result: decide(scores).result });
    } catch (error) {
      console.error(file, String(error));
    }
  }
}
for (const kind of new Set(all.map((r) => r.kind))) {
  const rows = all.filter((r) => r.kind === kind);
  const count = (result: string) => rows.filter((r) => r.result === result).length;
  console.log(`${kind}: ${rows.length} photos, ${count("approved")} accepted, ${count("held")} held, ${count("rejected")} rejected`);
}
console.log(`${Math.round(ms / all.length)} ms per photo`);
if (process.argv[3]) fs.writeFileSync(process.argv[3], JSON.stringify(all, null, 1));
process.exit(0);
