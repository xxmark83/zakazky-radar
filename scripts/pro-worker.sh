#!/usr/bin/env bash
# Samostatná pracovní kopie aplikace na Linuxu, bez git push.
set -euo pipefail
cd "$(dirname "$0")/.."
: "${PRO_DATABASE_URL:?Chybí PRO_DATABASE_URL}"
job=${1:-sk}
case "$job" in
  sk) feeds=(uvo crz); run=(npm run sync:sk) ;;
  profily) feeds=(profily); run=(node scripts/crawl.mjs) ;;
  vhodne) feeds=(vhodne); run=(node scripts/vhodne.mjs) ;;
  isvz) feeds=(isvz-vysledky isvz-dns); run=(node scripts/isvz.mjs) ;;
  smlouvy) feeds=(smlouvy-it); run=(node scripts/smlouvy.mjs) ;;
  attachments) feeds=(attachments); run=(node_modules/.bin/tsx scripts/attachments.ts) ;;
  *) echo "Neznámá úloha" >&2; exit 2 ;;
esac
exec 9>"data/.$job.lock"
flock -n 9 || exit 1
transfer=(node_modules/.bin/tsx scripts/feeds.ts)
if [[ "$job" != attachments ]]; then "${transfer[@]}" pull "${feeds[@]}"; fi
"${run[@]}"
"${transfer[@]}" push "${feeds[@]}"
