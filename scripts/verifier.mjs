#!/usr/bin/env node
// Vérification avant envoi : lint, puis build de frontend/.
// Écrit la fin de la sortie dans .vca-tmp/preuve.txt. Code de sortie 1 si une étape échoue.
// Appelé par le skill vca-push (étape 7). Usage : node scripts/verifier.mjs
import { spawnSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const racine = spawnSync("git", ["rev-parse", "--show-toplevel"], { encoding: "utf8" }).stdout.trim() || process.cwd();
const npm = process.platform === "win32" ? "npm.cmd" : "npm";
const etapes = ["lint", "build"];
const lignes = [];
let echec = null;

for (const etape of etapes) {
  const r = spawnSync(npm, ["run", etape], {
    cwd: join(racine, "frontend"),
    encoding: "utf8",
    shell: process.platform === "win32",
    maxBuffer: 50 * 1024 * 1024,
  });
  const sortie = `${r.stdout || ""}${r.stderr || ""}`.trimEnd();
  process.stdout.write(`\n=== npm run ${etape} ===\n${sortie}\n`);
  lignes.push(`=== npm run ${etape} (code ${r.status}) ===`, ...sortie.split(/\r?\n/).slice(-25));
  if (r.status !== 0) { echec = etape; break; }
}

const verdict = echec ? `ÉCHEC : npm run ${echec}. Rien ne part : corrige, puis relance.` : "OK : lint et build réussis.";
lignes.push("", verdict);
mkdirSync(join(racine, ".vca-tmp"), { recursive: true });
writeFileSync(join(racine, ".vca-tmp", "preuve.txt"), lignes.join("\n") + "\n", "utf8");
console.log(`\n${verdict}\nPreuve : .vca-tmp/preuve.txt`);
process.exit(echec ? 1 : 0);
