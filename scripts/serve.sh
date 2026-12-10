#!/usr/bin/env bash
# Serve the hub and each site on its own port, so each site is its own origin
# (like separate domains on the web):
#   hub :8000  stays :8001  tours :8002  eats :8003
# Listens on localhost only. To open it from another device on your tailnet:
#   BIND="127.0.0.1 $(tailscale ip -4)" ./scripts/serve.sh
# Ctrl+C stops them all.
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
read -r -a hosts <<< "${BIND:-127.0.0.1}"
pids=()
trap 'kill "${pids[@]}" 2>/dev/null' EXIT INT TERM
for host in "${hosts[@]}"; do
  python3 -m http.server 8000 --bind "$host" --directory "$root" >/dev/null 2>&1 & pids+=($!)
  python3 -m http.server 8001 --bind "$host" --directory "$root/sites/stays" >/dev/null 2>&1 & pids+=($!)
  python3 -m http.server 8002 --bind "$host" --directory "$root/sites/tours" >/dev/null 2>&1 & pids+=($!)
  python3 -m http.server 8003 --bind "$host" --directory "$root/sites/eats" >/dev/null 2>&1 & pids+=($!)
done
for host in "${hosts[@]}"; do
  [ "$host" = 127.0.0.1 ] && host=localhost
  echo "Hub http://$host:8000   Stays :8001   Tours :8002   Eats :8003"
done
wait
