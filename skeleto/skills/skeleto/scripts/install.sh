#!/bin/sh
# Installs Skeleto, skeleto-explorer and skeleto-express into the application in the current directory, built from the repository this skill lives in.
# All three packages are packed into ./vendor and installed from there, so the application keeps the exact versions it was built against.
# `npm test` of the application runs the tests at the project root (main.test.ts, gaps.test.ts) and under test/, and is set to run the usual terminal reporter and, beside it, the live viewer of skeleto-explorer (a page on a free local port, address printed once, closed when the run ends); SKELETO_LIVE=0 switches the viewer off.
# The explorer gives the application the `skeleto-explorer` command (check, build, affected, read); skeleto-express turns use cases into Express routes for the controllers.
set -e
here=$(cd "$(dirname "$0")" && pwd -P)
repo=$(cd "$here/../../.." && pwd -P)
app=$(pwd -P)

[ -f "$app/package.json" ] || npm init -y >/dev/null
npm pkg set type=module >/dev/null

(cd "$repo" && npm install --silent && npm run --silent build)
version=$(node -p "require('$repo/package.json').version")
explorer=$(node -p "require('$repo/packages/explorer/package.json').version")
express=$(node -p "require('$repo/packages/express/package.json').version")
mkdir -p "$app/vendor"
(cd "$repo" && npm pack --silent --pack-destination "$app/vendor" >/dev/null)
(cd "$repo/packages/explorer" && npm pack --silent --pack-destination "$app/vendor" >/dev/null)
(cd "$repo/packages/express" && npm pack --silent --pack-destination "$app/vendor" >/dev/null)
npm install "./vendor/skeleto-$version.tgz" "./vendor/skeleto-explorer-$explorer.tgz" "./vendor/skeleto-express-$express.tgz"
npm install --save-dev tsx typescript @types/node
npm pkg set scripts.test="tsx --test --test-reporter=spec --test-reporter-destination=stdout --test-reporter=skeleto-explorer/reporter --test-reporter-destination=stdout '*.test.ts' 'test/**/*.test.ts'" >/dev/null
echo "skeleto $version and skeleto-explorer $explorer and skeleto-express $express installed from $repo"
