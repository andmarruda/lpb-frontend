#!/bin/bash
# Builds, tests and publishes every package to npm in dependency order.
#   scripts/publish.sh            publish
#   scripts/publish.sh --dry-run  show what would be published
# Needs `npm login` with access to the @andmarruda scope.
set -e
cd "$(dirname "$0")/.."
DRY_RUN="$1"

npm run build
npm test

for pkg in core conformance react vue svelte; do
  (cd "packages/$pkg" && npm publish --access public $DRY_RUN)
done
# Angular is published from the ng-packagr output
(cd packages/angular/dist && npm publish --access public $DRY_RUN)
