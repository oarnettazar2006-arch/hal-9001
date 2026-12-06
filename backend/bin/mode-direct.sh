#!/usr/bin/env bash
# Mode direct de la finale (O10) : une seule commande, lancée sur le Mac d'Oscar.
#
#   bash backend/bin/mode-direct.sh              # tout : base neuve, serveur, Ministral, Whisper, tunnel, veille coupée
#   bash backend/bin/mode-direct.sh --sans-tunnel  # pareil, sans ngrok (essai en local)
#   bash backend/bin/mode-direct.sh --vierge       # démo libre (T03) : aucune fiche, secteur neutre, Formation gardée
#
# Étapes :
#   1. clé du relais : lue dans .vca-tmp/relay-secret (créée par Python `secrets` si absente, droits 600) ;
#   2. copie neuve de la base de démo sauvegardée .vca-tmp/demo-data-o14/ dans .vca-tmp/mode-direct-data/ ;
#   3. remise dans la scène « depart » d'O16 (hal-demo-reset : Léna rouverte, proposition en attente, dates du jour) ;
#      avec --vierge (T03) : base vidée de toute fiche, question et proposition (hal-demo-reset --vierge),
#      un seul secteur au nom neutre (backend/config/secteurs-vierge.json) ; vidéos et documents de Michel gardés ;
#   4. serveur Python sur 127.0.0.1:8000 avec cette base et la clé, Whisper préchargé, Ministral gardé chargé ;
#   5. ngrok http 8000 --url <domaine fixe> ; 6. caffeinate : le Mac ne dort pas ; 7. état affiché.
# Ctrl-C arrête seulement les processus lancés ici, par leur PID. Jamais pkill.
# La clé n'est jamais affichée. Rien n'est écrit dans Git (.vca-tmp/ est ignoré).
set -euo pipefail

DOMAIN="https://emphatic-tank-barman.ngrok-free.dev"
PORT=8000
CHAT_MODEL="${HAL_CHAT_MODEL:-ministral-3:14b}"
OLLAMA="${HAL_OLLAMA_URL:-http://127.0.0.1:11434}"
NGROK="${NGROK_BIN:-$HOME/.local/bin/ngrok}"
TUNNEL=1
VIERGE=0
for arg in "$@"; do
  case "$arg" in
    --sans-tunnel) TUNNEL=0 ;;
    --vierge) VIERGE=1 ;;
    -h|--help) sed -n 2,17p "$0"; exit 0 ;;
    *) echo "Option inconnue : $arg" >&2; exit 2 ;;
  esac
done

BACKEND="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
# Dossier principal du dépôt, même depuis un worktree : .vca-tmp/ y vit.
COMMON_GIT="$(git -C "$BACKEND" rev-parse --path-format=absolute --git-common-dir)"
ROOT="$(dirname "$COMMON_GIT")"
TMP="$ROOT/.vca-tmp"
SAVED="$TMP/demo-data-o14"
DATA="$TMP/mode-direct-data"
KEY_FILE="$TMP/relay-secret"
LOGS="$TMP/mode-direct-logs"

say() { printf '%s  %s\n' "$(date +%H:%M:%S)" "$*"; }
fail() { say "ERREUR : $*" >&2; exit 1; }

PIDS=()
cleanup() {
  trap - INT TERM EXIT
  say "Arrêt des processus lancés par ce script (PID ${PIDS[*]:-aucun})."
  for pid in "${PIDS[@]:-}"; do
    [ -n "$pid" ] && kill "$pid" 2>/dev/null || true
  done
  for pid in "${PIDS[@]:-}"; do
    [ -n "$pid" ] && wait "$pid" 2>/dev/null || true
  done
  # Ministral quitte la mémoire (aucune génération, keep_alive 0).
  curl -s -o /dev/null --max-time 5 "$OLLAMA/api/generate" \
    -d "{\"model\":\"$CHAT_MODEL\",\"keep_alive\":0}" || true
  say "Fini. La base de la finale reste dans $DATA (refaite à chaque lancement)."
}
trap cleanup INT TERM EXIT

# 0. Vérifications, sans rien arrêter d'autre.
[ -d "$SAVED" ] || fail "base sauvegardée absente : $SAVED"
if lsof -ti ":$PORT" >/dev/null 2>&1; then
  fail "le port $PORT est déjà pris. Arrête l'autre serveur (lsof -ti :$PORT | xargs kill), puis relance."
fi
curl -s -o /dev/null --max-time 3 "$OLLAMA/api/tags" || fail "Ollama ne répond pas sur $OLLAMA. Lance l'app Ollama."
if [ "$TUNNEL" = 1 ]; then
  [ -x "$NGROK" ] || fail "ngrok absent : $NGROK"
  if curl -s -o /dev/null --max-time 2 http://127.0.0.1:4040/api/tunnels; then
    fail "un autre agent ngrok tourne déjà (port 4040). Le plan gratuit n'en permet qu'un."
  fi
fi
mkdir -p "$LOGS"

# 1. Clé du relais : tirée une fois par Python `secrets`, jamais affichée.
if [ ! -s "$KEY_FILE" ]; then
  (umask 177 && python3 -c 'import secrets; print(secrets.token_urlsafe(32))' > "$KEY_FILE")
  say "Clé du relais créée : $KEY_FILE (droits 600). Mets la même valeur dans HAL_RELAY_KEY côté Next.js."
else
  chmod 600 "$KEY_FILE"
  say "Clé du relais lue : $KEY_FILE"
fi
read -r HAL_RELAY_KEY < "$KEY_FILE" || true
[ -n "$HAL_RELAY_KEY" ] || fail "clé vide dans $KEY_FILE"

# 2. Copie neuve de la base sauvegardée (l'original ne bouge jamais).
rm -rf "$DATA"
cp -R "$SAVED" "$DATA"
say "Base neuve : copie de $SAVED"

# 3. Scène « depart », ou base vierge pour la démo libre (T03).
uv sync --project "$BACKEND" --quiet
SECTORS="$BACKEND/config/secteurs.json"
SCENE="scène « depart »"
if [ "$VIERGE" = 1 ]; then
  HAL_DATA_DIR="$DATA" "$BACKEND/.venv/bin/hal-demo-reset" --vierge
  SECTORS="$BACKEND/config/secteurs-vierge.json"
  SCENE="base vierge, démo libre"
else
  HAL_DATA_DIR="$DATA" "$BACKEND/.venv/bin/hal-demo-reset"
fi

# 4. Serveur Python : la base, la clé, Whisper préchargé, Ministral gardé chargé.
say "Serveur Python : démarrage (Whisper se charge, quelques secondes)."
# La clé passe au serveur seul par l'environnement, jamais en argument (invisible dans ps).
export HAL_RELAY_KEY
HAL_DATA_DIR="$DATA" HAL_PORT="$PORT" HAL_SECTORS_PATH="$SECTORS" \
  HAL_WHISPER_PRELOAD=1 HAL_CHAT_KEEP_ALIVE=-1m \
  "$BACKEND/.venv/bin/hal-serve" > "$LOGS/serveur.log" 2>&1 &
PIDS+=("$!")
SERVER_PID=$!
export -n HAL_RELAY_KEY
for _ in $(seq 1 120); do
  kill -0 "$SERVER_PID" 2>/dev/null || fail "le serveur s'est arrêté. Journal : $LOGS/serveur.log"
  curl -s -o /dev/null --max-time 1 "http://127.0.0.1:$PORT/health" && break
  sleep 1
done
HEALTH="$(curl -s --max-time 5 -H "x-hal-relay-key: $HAL_RELAY_KEY" "http://127.0.0.1:$PORT/health" || true)"
case "$HEALTH" in *'"statut":"ok"'*) ;; *) fail "le serveur ne répond pas. Journal : $LOGS/serveur.log" ;; esac

# Ministral en mémoire tout de suite, et pour toute la démo (chargement seul, aucune génération).
say "Ministral : chargement en mémoire ($CHAT_MODEL)."
curl -s -o /dev/null --max-time 180 "$OLLAMA/api/generate" \
  -d "{\"model\":\"$CHAT_MODEL\",\"keep_alive\":\"-1m\"}" || say "Attention : Ministral ne s'est pas chargé."

# 5. Tunnel vers le domaine fixe.
if [ "$TUNNEL" = 1 ]; then
  "$NGROK" http "$PORT" --url "$DOMAIN" --log stdout --log-format logfmt > "$LOGS/ngrok.log" 2>&1 &
  PIDS+=("$!")
  NGROK_PID=$!
  for _ in $(seq 1 30); do
    kill -0 "$NGROK_PID" 2>/dev/null || fail "ngrok s'est arrêté. Journal : $LOGS/ngrok.log"
    curl -s --max-time 1 http://127.0.0.1:4040/api/tunnels | grep -q "emphatic-tank-barman" && break
    sleep 1
  done
fi

# 6. Pas de veille tant que le script tourne (-i : système, -d : écran, -w : suit ce script).
caffeinate -i -d -w "$$" &
PIDS+=("$!")

# 7. État.
OPEN="$(sqlite3 "$DATA/hal.sqlite3" "SELECT COUNT(*) FROM signalements WHERE statut = 'ouvert'" 2>/dev/null || echo '?')"
LOADED="non"
curl -s --max-time 3 "$OLLAMA/api/ps" | grep -q "\"$CHAT_MODEL\"" && LOADED="oui"
PUBLIC="coupé (--sans-tunnel)"
if [ "$TUNNEL" = 1 ]; then
  CODE="$(curl -s -o /dev/null -w '%{http_code}' --max-time 10 -H 'ngrok-skip-browser-warning: 1' "$DOMAIN/health" || true)"
  PUBLIC="$DOMAIN (santé publique : $CODE)"
fi
cat <<EOF

=== Mode direct prêt ($(date +%H:%M)) ===
Serveur Python : http://127.0.0.1:$PORT, PID $SERVER_PID, clé exigée
Base           : $DATA ($SCENE, $OPEN fiches ouvertes)
Secteurs       : $SECTORS
Ministral      : chargé en mémoire : $LOADED
Whisper        : préchargé au démarrage
Tunnel         : $PUBLIC
Veille         : coupée (caffeinate)
Journaux       : $LOGS
Côté Next.js   : ECHO_MODE=auto, BACKEND_URL=$DOMAIN, HAL_RELAY_KEY = contenu de .vca-tmp/relay-secret
Ctrl-C pour tout arrêter. Avant chaque scène : Ctrl-C puis relancer (base remise à zéro).
EOF

# Reste ouvert tant que le serveur tourne.
wait "$SERVER_PID"
