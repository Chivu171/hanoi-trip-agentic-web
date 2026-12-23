#!/usr/bin/env bash
# Deploy the hub and the three sites to Cloudflare, each as its own Worker that serves only that
# site's static files (Workers static assets; docs/architecture.md §6, docs/deploy.md). Each gets
# its own origin: https://<name>.<account subdomain>.workers.dev. Needs `npx wrangler login` once.
#
#   ./scripts/deploy.sh                  # all four: hub, stays, tours, eats
#   ./scripts/deploy.sh stays eats       # only these
#   ./scripts/deploy.sh proxy            # the LLM proxy (llm-proxy/), with the deployed origins
#   ./scripts/deploy.sh --dry-run ...    # build and list, upload nothing
#
# The repo stays in dev mode (partners on this machine). For the upload, the script switches the
# partner URLs to the https ones in shared/js/core/sites.js (scripts/partners.mjs --deploy, then
# npm run agents), deploys, and switches back, so git shows no change afterwards.
#
# The config files are in deploy/<site>.jsonc, outside the folders they serve, so nothing but the
# site's own files is uploaded. Never run a bare `wrangler deploy` or `wrangler pages project
# create` in the repo root: newer wrangler then uploads the whole folder (23/12 incident).
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
dry=(); picked=()
for arg in "$@"; do [ "$arg" = "--dry-run" ] && dry=(--dry-run) || picked+=("$arg"); done
[ ${#picked[@]} -eq 0 ] && picked=(hub stays tours eats)
export WRANGLER_HIDE_BANNER=true

build_hub() {
  local out="$root/dist/hub"
  rm -rf "$out"; mkdir -p "$out/sites/stays/js/shared/core" "$out/sites/tours"
  cp "$root/index.html" "$root/hub.css" "$root/hub.js" "$out/"
  cp "$root/sites/stays/js/shared/core/sites.js" "$out/sites/stays/js/shared/core/"
  cp "$root/sites/tours/favicon.svg" "$out/sites/tours/"
}

export AGENTIC_WEB="${AGENTIC_WEB:-$root/../agentic-web}"
to_mode() { (cd "$root" && node scripts/partners.mjs ${1:+"$1"} >/dev/null && ./scripts/build-agents.sh >/dev/null); }
if [ ${#dry[@]} -eq 0 ]; then
  to_mode --deploy
  trap 'to_mode; echo "Partner URLs back to dev mode."' EXIT
fi

for site in "${picked[@]}"; do
  if [ "$site" = proxy ]; then
    echo "── proxy: llm-proxy/worker.js (ALLOWED_ORIGINS = the deployed sites)"
    (cd "$root/llm-proxy" && npx --yes wrangler deploy --config wrangler.jsonc ${dry[@]+"${dry[@]}"})
    continue
  fi
  config="$root/deploy/$site.jsonc"
  [ -f "$config" ] || { echo "Unknown site $site (use hub, stays, tours, eats)" >&2; exit 1; }
  dir="$root/sites/$site"; [ "$site" = hub ] && { build_hub; dir="$root/dist/hub"; }
  # Refuse to upload anything git ignores (config.local.json, raw data, keys).
  ignored="$(git -C "$root" ls-files --others --ignored --exclude-standard -- "${dir#$root/}" | grep -v '^dist/hub/' || true)"
  [ -z "$ignored" ] || { echo "Refusing: $site has ignored files that would be uploaded:" >&2; echo "$ignored" >&2; exit 1; }
  echo "── $site: $(find "$dir" -type f | wc -l | tr -d ' ') files from ${dir#$root/}"
  (cd "$root/deploy" && npx --yes wrangler deploy --config "$config" ${dry[@]+"${dry[@]}"})
done
