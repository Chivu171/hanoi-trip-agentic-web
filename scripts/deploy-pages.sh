#!/usr/bin/env bash
# Deploy the hub and the three sites to Cloudflare Pages, one project (one origin) each
# (docs/architecture.md §6, docs/deploy.md). Needs `npx wrangler login` done once on this machine.
#
#   ./scripts/deploy-pages.sh                 # all four
#   ./scripts/deploy-pages.sh stays eats      # only these (hub, stays, tours, eats)
#   ./scripts/deploy-pages.sh --create ...    # first time: create the projects too
#
# Each site folder is deployed as it is in the working tree, so commit first. The hub is copied
# into dist/hub (index.html, hub.css, hub.js and the two files it imports from sites/).
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
create=0; picked=()
for arg in "$@"; do [ "$arg" = "--create" ] && create=1 || picked+=("$arg"); done
[ ${#picked[@]} -eq 0 ] && picked=(hub stays tours eats)

project() { case "$1" in hub) echo hanoi-trip;; stays) echo hanoi-stays;; tours) echo hanoi-footsteps;; eats) echo hanoi-eats;;
  *) echo "Unknown site $1 (use hub, stays, tours, eats)" >&2; exit 1;; esac; }

build_hub() {
  local out="$root/dist/hub"
  rm -rf "$out"; mkdir -p "$out/sites/stays/js/shared/core" "$out/sites/tours"
  cp "$root/index.html" "$root/hub.css" "$root/hub.js" "$out/"
  cp "$root/sites/stays/js/shared/core/sites.js" "$out/sites/stays/js/shared/core/"
  cp "$root/sites/tours/favicon.svg" "$out/sites/tours/"
  echo "$out"
}

[ -n "$(git -C "$root" status --porcelain sites index.html hub.css hub.js)" ] && echo "Note: uncommitted changes in the site files are deployed too." >&2
for site in "${picked[@]}"; do
  name="$(project "$site")"
  if [ "$site" = hub ]; then dir="$(build_hub)"; else dir="$root/sites/$site"; fi
  if [ $create -eq 1 ]; then npx wrangler pages project create "$name" --production-branch main || true; fi
  echo "── $site → $name"
  npx wrangler pages deploy "$dir" --project-name "$name" --branch main --commit-dirty=true
done
