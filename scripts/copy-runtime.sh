#!/usr/bin/env bash
# Copy the agent runtime from the challenge repo's agentify-website skill into each site,
# unchanged. Each site is deployed on its own origin, so it carries its own copy.
#
#   npm run runtime                 # every site that has an agents/ folder with a .hocon
#   npm run runtime -- eats stays   # only these sites
#
# The challenge repo lives next to this one (../agentic-web). Override with AGENTIC_WEB=...
# We build against one commit of it (RUNTIME_COMMIT below; see docs/architecture.md 7.1).
# Never edit sites/<site>/runtime/: `npm test` fails if a copy differs from the skill's.
set -euo pipefail
RUNTIME_COMMIT="b33d11b"
root="$(cd "$(dirname "$0")/.." && pwd)"
repo="${AGENTIC_WEB:-$root/../agentic-web}"
skill="$repo/skills/agentify-website"
if [ ! -d "$skill/runtime" ]; then
  echo "No skill at $skill. Clone https://github.com/cognizant-ai-labs/agentic-web next to this repo, or set AGENTIC_WEB." >&2
  exit 1
fi
head="$(git -C "$repo" rev-parse --short=7 HEAD)"
if [ "$head" != "$RUNTIME_COMMIT" ]; then
  echo "warning: $repo is at $head, this project builds against $RUNTIME_COMMIT." >&2
  echo "         Read what changed (git -C $repo log $RUNTIME_COMMIT..HEAD -- skills), then update RUNTIME_COMMIT here." >&2
fi
sites=("$@")
if [ ${#sites[@]} -eq 0 ]; then
  for dir in "$root"/sites/*/; do
    compgen -G "$dir/agents/*.hocon" > /dev/null && sites+=("$(basename "$dir")")
  done
fi
for site in "${sites[@]}"; do
  rsync -a --delete "$skill/runtime/" "$root/sites/$site/runtime/"
  echo "runtime $head -> sites/$site/runtime"
done
