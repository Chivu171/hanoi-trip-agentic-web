#!/usr/bin/env bash
# Build each site's agent network with the challenge repo's agentify-website skill:
#   sites/<site>/agents/<network>.hocon -> sites/<site>/<network>.network.json
# plus the discovery files and bridge/ the build writes (never edit those by hand).
#
#   npm run agents             # build every site that has agents/*.hocon
#   npm run agents -- --check  # check only, write nothing (npm test runs this)
#
# It first writes the directory's .hocon, allowed_peers and the proxy's origins from
# sites/hub/members.json (scripts/directory.mjs): one members entry, then npm run agents, is the
# whole join (docs/agent-directory.md). PARTNERS_MODE=deploy (scripts/deploy.sh) uses the https URLs.
#
# The challenge repo lives next to this one (../agentic-web); override with AGENTIC_WEB=...
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
skill="${AGENTIC_WEB:-$root/../agentic-web}/skills/agentify-website"
[ -f "$skill/scripts/build_network.mjs" ] || { echo "No skill at $skill (see scripts/copy-runtime.sh)." >&2; exit 1; }
directory=()
for arg in "$@"; do [ "$arg" = --check ] && directory+=(--check); done
[ "${PARTNERS_MODE:-dev}" = deploy ] && directory+=(--deploy)
node "$root/scripts/directory.mjs" ${directory[@]+"${directory[@]}"}
for hocon in "$root"/sites/*/agents/*.hocon; do
  [ -e "$hocon" ] || continue
  site="$(dirname "$(dirname "$hocon")")"
  name="$(basename "$hocon" .hocon)"
  echo "── $(basename "$site"): $name"
  node "$skill/scripts/build_network.mjs" "$hocon" \
    --manifest "$site/agent-manifest.json" --runtime "$site/runtime" --out "$site/$name.network.json" "$@"
done
