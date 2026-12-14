#!/bin/bash
set -euo pipefail

job=${1:-}
case "$job" in
  discover|refresh-hot|refresh-news|refresh-store|refresh-players|refresh-reviews|rescore) ;;
  *) echo "Unknown scheduled job: $job" >&2; exit 64 ;;
esac

# systemd already prevents overlapping starts of one instance. Cover manual runs too.
exec 9>"/run/eatracker-crawler-$job.lock"
flock -n 9 || { echo "$job already running, skipping"; exit 0; }

# Each container has its own Steam limiter, so queue different jobs behind one lock.
exec 8>/run/eatracker-crawler.lock
flock 8
if [[ "$job" == refresh-reviews && "${2:-}" == --all ]]; then
  set -- "$job" --all
else
  set -- "$job"
fi
exec docker run --rm --init --pull=never \
  --name "eatracker-crawler-$job" \
  --env-file /etc/eatracker/crawler.env \
  --network "${CRAWLER_NETWORK:-eatracker-db_default}" \
  "${CRAWLER_IMAGE:-ghcr.io/xhlovexh-lang/eatracker-crawler:latest}" "$@"
