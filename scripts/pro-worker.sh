#!/usr/bin/env bash
# Samostatná pracovní kopie aplikace na Linuxu, bez git push.
set -euo pipefail
cd "$(dirname "$0")/.."
: "${PRO_DATABASE_URL:?Chybí PRO_DATABASE_URL}"
job=${1:-sk}
case "$job" in
  sk) failed=0
      bash "$0" uvo || failed=1
      bash "$0" crz || failed=1
      exit "$failed" ;;
  uvo|crz) feeds=("$job"); run=(npm run sync:sk -- "$job") ;;
  profily) feeds=(profily); run=(node scripts/crawl.mjs) ;;
  vhodne) feeds=(vhodne); run=(node scripts/vhodne.mjs) ;;
  isvz) feeds=(isvz-vysledky isvz-dns); run=(node scripts/isvz.mjs) ;;
  history) feeds=(smlouvy-it); run=(node scripts/smlouvy.mjs --history) ;;
  smlouvy) feeds=(smlouvy-it); run=(node scripts/smlouvy.mjs) ;;
  documents) feeds=(attachments); run=(node_modules/.bin/tsx scripts/attachments.ts --registry) ;;
  attachments) feeds=(attachments); run=(node_modules/.bin/tsx scripts/attachments.ts) ;;
  *) echo "Neznámá úloha" >&2; exit 2 ;;
esac
exec 9>"data/.${feeds[0]}.lock"
flock -n 9 || exit 1
transfer=(node_modules/.bin/tsx scripts/feeds.ts)
"${transfer[@]}" pull "${feeds[@]}"
if [[ "$job" == documents ]]; then
  exec 8>data/.smlouvy-it.lock
  flock -n 8 || exit 1
  "${transfer[@]}" pull smlouvy-it
fi
"${run[@]}"
"${transfer[@]}" push "${feeds[@]}"
