#!/usr/bin/env node
// Hook « nouveautés » (UserPromptSubmit, Claude Code et Codex).
// À chaque message de l'humain, ajoute au contexte de l'agent :
//   - les nouveaux commentaires du Tableau ;
//   - les nouvelles fusions sur main.
// Se tait s'il n'y a rien de nouveau, dans un worktree (sous-session), si le n° du Tableau
// n'est pas encore rempli dans AGENTS.md, si gh ou le réseau ne répond pas, ou au-delà de 3 s.
// Les deux lectures GitHub tournent en même temps. Mesures : .vca-tmp/nouveautes-mesures.log.
// Intervalle minimal entre deux lectures : variable VCA_NOUVEAUTES_INTERVALLE (secondes, 0 par défaut).
import { execFile, execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync, appendFileSync } from "node:fs";
import { join, resolve } from "node:path";

const debut = Date.now();
const LIMITE_MS = 2500;

function sortir() { process.exit(0); }

function lancerAsync(cmd, args, cwd) {
  return new Promise((ok) => {
    execFile(cmd, args, { cwd, encoding: "utf8", timeout: LIMITE_MS, windowsHide: true }, (err, stdout) => ok(err ? null : stdout.trim()));
  });
}

// Une seule commande git pour la racine, le dossier git et le dossier commun.
let infos;
try {
  infos = execFileSync("git", ["rev-parse", "--path-format=absolute", "--show-toplevel", "--absolute-git-dir", "--git-common-dir"], {
    encoding: "utf8", timeout: 1000, stdio: ["ignore", "pipe", "ignore"], windowsHide: true,
  }).trim().split(/\r?\n/);
} catch { sortir(); }
const [racine, gitDir, commonDir] = infos;
if (!racine || !gitDir || !commonDir) sortir();

// Sous-session (worktree) : rien. Elle reçoit son contexte par le prompt de tâche.
if (resolve(racine, commonDir) !== resolve(gitDir)) sortir();

// N° du Tableau, lu dans AGENTS.md, partie 11.
let numero = null;
try {
  const m = readFileSync(join(racine, "AGENTS.md"), "utf8").match(/Tableau : issue n° `(\d+)`/);
  numero = m ? m[1] : null;
} catch { /* pas d'AGENTS.md */ }
if (!numero) sortir();

const dossier = join(racine, ".vca-tmp");
const fichierEtat = join(dossier, "nouveautes.json");
let etat = {};
try { if (existsSync(fichierEtat)) etat = JSON.parse(readFileSync(fichierEtat, "utf8")); } catch { etat = {}; }

const intervalle = Number(process.env.VCA_NOUVEAUTES_INTERVALLE || 0) * 1000;
if (intervalle && etat.derniereLecture && debut - etat.derniereLecture < intervalle) sortir();

const [brutTableau, brutMain] = await Promise.all([
  lancerAsync("gh", ["issue", "view", numero, "--json", "comments"], racine),
  lancerAsync("gh", ["api", "repos/{owner}/{repo}/commits?sha=main&per_page=10"], racine),
]);

const blocs = [];

// 1. Nouveaux commentaires du Tableau.
let commentaires = null;
try { commentaires = brutTableau ? JSON.parse(brutTableau).comments : null; } catch { commentaires = null; }
if (commentaires) {
  const depuis = etat.dernierCommentaire || null;
  const nouveaux = depuis ? commentaires.filter((c) => c.createdAt > depuis) : [];
  if (nouveaux.length) {
    const lignes = nouveaux.slice(-8).map((c) => {
      const texte = (c.body || "").replace(/\s+/g, " ").slice(0, 280);
      return `- ${c.author?.login || "?"} : ${texte}${c.url ? ` (${c.url})` : ""}`;
    });
    if (nouveaux.length > 8) lignes.unshift(`- (${nouveaux.length - 8} plus anciens non affichés : gh issue view ${numero} --comments)`);
    blocs.push(`Nouveaux messages du Tableau (issue ${numero}) :\n${lignes.join("\n")}`);
  }
  if (commentaires.length) etat.dernierCommentaire = commentaires[commentaires.length - 1].createdAt;
}

// 2. Nouvelles fusions sur main (lues sur GitHub, sans git fetch).
let commits = null;
try { commits = brutMain ? JSON.parse(brutMain) : null; } catch { commits = null; }
if (Array.isArray(commits) && commits.length) {
  const tete = commits[0].sha;
  if (etat.dernierMain && etat.dernierMain !== tete) {
    const idx = commits.findIndex((c) => c.sha === etat.dernierMain);
    const nouveaux = idx === -1 ? commits : commits.slice(0, idx);
    const lignes = nouveaux.slice(0, 8).map((c) => `- ${c.sha.slice(0, 7)} ${(c.commit?.message || "").split("\n")[0]}`);
    blocs.push(`Nouvelles fusions sur main :\n${lignes.join("\n")}\nPropose à l'humain de les intégrer à un moment calme (git fetch origin, puis git merge origin/main), et attends son oui.`);
  }
  etat.dernierMain = tete;
}

const texte = blocs.length ? `NOUVEAUTÉS (hook) :\n${blocs.join("\n\n")}` : "";
const duree = Date.now() - debut;
try {
  mkdirSync(dossier, { recursive: true });
  appendFileSync(join(dossier, "nouveautes-mesures.log"), `${new Date(debut).toISOString()}\t${duree} ms\t${texte.length} caractères\n`);
} catch { /* mesure facultative */ }

// Trop lent : on se tait sans enregistrer, pour redonner ces nouveautés au prochain message.
if (duree > 3000) sortir();

etat.derniereLecture = debut;
try { writeFileSync(fichierEtat, JSON.stringify(etat, null, 2), "utf8"); } catch { /* on réessaie au prochain message */ }

if (texte) process.stdout.write(texte + "\n");
sortir();
