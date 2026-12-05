// Prints the A4 brief page (/brief) to PDF for each replay demo state (O28),
// with headless Chrome: no library, no AI call. The Relève's « Voir mon brief »
// opens these files in replay mode (frontend/lib/hal/demo.ts, PDF_BRIEF).
//
// 1. Build and start the site in replay mode:
//      NEXT_PUBLIC_USE_MOCKS=0 ECHO_MODE=replay npm --prefix frontend run build
//      NEXT_PUBLIC_USE_MOCKS=0 ECHO_MODE=replay npx --prefix frontend next start -p 3128
// 2. node frontend/scripts/briefs-demo.mjs http://localhost:3128
// Re-run it whenever the replayed brief is re-recorded (frontend/lib/api/replay/brief-gare*.json).
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const CHROME =
  process.env.CHROME_PATH ??
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const base = (process.argv[2] ?? "http://localhost:3000").replace(/\/$/, "");
const frontend = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const sortie = path.join(frontend, "public", "briefs");
// Temporary Chrome profiles go to .vca-tmp/ (AGENTS.md, part 5).
const temporaire = path.join(frontend, "..", ".vca-tmp");

// Scene link (cookies of the demo state), then the brief page.
const ETATS = [
  { scene: "apres-lena", fichier: "brief-avant-marc.pdf" },
  { scene: "apres-marc", fichier: "brief-apres-marc.pdf" },
];

mkdirSync(sortie, { recursive: true });
mkdirSync(temporaire, { recursive: true });

for (const { scene, fichier } of ETATS) {
  const profil = mkdtempSync(path.join(temporaire, "chrome-brief-"));
  const cible = path.join(sortie, fichier);
  try {
    execFileSync(
      CHROME,
      [
        "--headless=new",
        "--disable-gpu",
        "--no-first-run",
        "--no-default-browser-check",
        `--user-data-dir=${profil}`,
        "--no-pdf-header-footer",
        // Lets the page fetch the replayed brief before printing.
        "--virtual-time-budget=20000",
        `--print-to-pdf=${cible}`,
        `${base}/api/demo/scene/${scene}?vers=/brief`,
      ],
      { stdio: "inherit" },
    );
  } finally {
    rmSync(profil, { recursive: true, force: true });
  }
  console.log(`${fichier} : ${statSync(cible).size} octets (scène ${scene})`);
}
