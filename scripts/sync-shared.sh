#!/usr/bin/env bash
# Copy the shared code into every site. Each site is deployed on its own origin, so it
# carries its own copy:
#   shared/js/      -> sites/<site>/js/shared/
#   shared/css/base.css -> sites/<site>/css/base.css
#   shared/vendor/  -> sites/<site>/vendor/
# Never edit the copies; edit shared/ and run this. `npm test` fails if they drift.
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
for site in stays tours eats; do
  dst="$root/sites/$site"
  mkdir -p "$dst/js/shared" "$dst/css" "$dst/vendor"
  rsync -a --delete "$root/shared/js/" "$dst/js/shared/"
  rsync -a --delete "$root/shared/vendor/" "$dst/vendor/"
  cp "$root/shared/css/base.css" "$dst/css/base.css"
  echo "synced $site"
done
