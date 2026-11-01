#!/bin/bash
# Builds the demo bundles and the demo Laravel app, starts it and runs the
# Playwright suite against it. LPB_PATH points at the Laravel package.
set -e
cd "$(dirname "$0")"
LPB_PATH="${LPB_PATH:-../../lpb}"
PORT=8099
NAME=lpb-e2e

npx vite build --config vite.config.ts

rm -rf .context && mkdir -p .context
rsync -a --exclude vendor --exclude .git --exclude node_modules --exclude .phpunit.cache "$LPB_PATH/" .context/lpb/
cp -r laravel .context/laravel
cp Dockerfile .context/
docker build -t $NAME .context

docker rm -f $NAME >/dev/null 2>&1 || true
trap 'docker rm -f $NAME >/dev/null 2>&1 || true' EXIT
docker run -d --name $NAME -p $PORT:8000 $NAME >/dev/null
until curl -sf "http://localhost:$PORT/react/home" >/dev/null; do sleep 1; done

E2E_BASE_URL="http://localhost:$PORT" npx playwright test "$@"
