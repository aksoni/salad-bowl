#!/usr/bin/env bash
# Builds the game and deploys it to its Azure web app (App Service, Linux, Node 22).
#
#   scripts/deploy-azure.sh <resource-group> <app-name>
#
# Needs the Azure CLI, signed in (az login). The web app runs:
#   node server/dist/server/src/index.js
# which serves both the game's pages (client/dist) and its live connection (socket.io).
# Rooms live in the server's memory, so keep the app on a single instance, with WebSockets
# and Always On turned on. A deploy restarts the app, which ends any games in progress.
set -euo pipefail

RG=${1:?usage: deploy-azure.sh <resource-group> <app-name>}
APP=${2:?usage: deploy-azure.sh <resource-group> <app-name>}
ROOT=$(cd "$(dirname "$0")/.." && pwd)
STAGE=$(mktemp -d)
trap 'rm -rf "$STAGE"' EXIT

echo "Building..."
(cd "$ROOT/client" && npm run build)
(cd "$ROOT/server" && rm -rf dist && npm run build)

echo "Packaging..."
mkdir -p "$STAGE/app/client" "$STAGE/app/server"
cp -R "$ROOT/client/dist" "$STAGE/app/client/dist"
cp -R "$ROOT/server/dist" "$STAGE/app/server/dist"
cp "$ROOT/server/package.json" "$ROOT/server/package-lock.json" "$STAGE/app/server/"
# Only what the server needs to run (express, socket.io, nanoid: plain JavaScript, so packages
# installed here run the same on Azure's Linux)
(cd "$STAGE/app/server" && npm ci --omit=dev --no-audit --no-fund --silent)
(cd "$STAGE/app" && zip -qr "$STAGE/app.zip" .)
echo "Package: $(du -h "$STAGE/app.zip" | cut -f1)"

echo "Deploying to $APP..."
# --clean removes files from the last deploy that this one doesn't have. The CLI's own wait for
# the app to restart can hang long after it's up (--track-status false), so check the site here
az webapp deploy --resource-group "$RG" --name "$APP" --src-path "$STAGE/app.zip" --type zip \
  --clean true --track-status false --only-show-errors

HOST=$(az webapp show --resource-group "$RG" --name "$APP" --query defaultHostName -o tsv)
echo "Waiting for https://$HOST to come back up..."
for _ in $(seq 1 36); do
  if curl -sf --max-time 10 "https://$HOST/socket.io/?EIO=4&transport=polling" >/dev/null; then
    echo "Done: https://$HOST"
    exit 0
  fi
  sleep 5
done
echo "Deployed, but https://$HOST hasn't answered after 3 minutes. Check the log stream:"
echo "  az webapp log tail --resource-group $RG --name $APP"
exit 1
