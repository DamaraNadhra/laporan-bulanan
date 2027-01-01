#!/usr/bin/env bash
# Checks our own WAHA container from docker compose without linking a number. Used by CI.
set -euo pipefail
cd "$(dirname "$0")/.."

app=${APP_URL:-http://localhost:3100}
waha=http://127.0.0.1:${WAHA_PORT:-3180}
sql() { docker compose exec -T postgres psql -U laporan -d laporan -qtAc "$1"; }

# Signs in by writing a session, so this does not depend on the login page.
cookie_for() {
  local token hash
  token=$(openssl rand -hex 32)
  hash=$(printf %s "$token" | sha256sum | cut -d' ' -f1)
  sql "insert into sessions (token_hash, user_id, expires_at) select '$hash', id, now() + interval '1 hour' from users where username = '$1'"
  echo "laporan_session=$token"
}

fail() { echo "::error::$1"; exit 1; }

for _ in $(seq 60); do
  code=$(curl -s -o /dev/null -w '%{http_code}' -H "X-Api-Key: $WAHA_API_KEY" "$waha/api/sessions?all=true" || true)
  [ "$code" = 200 ] && break
  sleep 2
done
[ "$code" = 200 ] || fail "WAHA answered $code"
[ "$(curl -s -o /dev/null -w '%{http_code}' "$waha/api/sessions")" = 401 ] || fail "WAHA answers without its key"
[ "$(curl -s -H "X-Api-Key: $WAHA_API_KEY" "$waha/api/server/version" | grep -o '"engine":"[A-Z]*"')" = '"engine":"GOWS"' ] || fail "Not the GOWS engine"
curl -s -H "X-Api-Key: $WAHA_API_KEY" "$waha/api/server/version"; echo
# Sending a file is part of the free version. Without a session WAHA cannot send, but it says so only after accepting the
# request: a licence or a file that is too large (this one is 30 MB as sent) would be refused with another answer.
file=$(mktemp)
{ printf '{"session":"default","chatId":"61491570006@c.us","caption":"Percobaan","file":{"mimetype":"application/pdf","filename":"percobaan.pdf","data":"'; head -c 22500000 /dev/zero | base64 -w0; printf '"}}'; } >"$file"
answer=$(curl -s -w ' %{http_code}' -H "X-Api-Key: $WAHA_API_KEY" -H 'content-type: application/json' --data-binary @"$file" "$waha/api/sendFile")
rm "$file"
echo "$answer"
grep -qi 'plus' <<<"$answer" && fail "Sending files needs WAHA Plus"
grep -qi 'session.*not exist' <<<"$answer" || fail "WAHA refuses the file for another reason"
docker compose --profile whatsapp port waha 3000 | grep -q '^127.0.0.1:' || fail "WAHA is reachable from outside"

# The app was recreated with the key, so wait for it.
for _ in $(seq 60); do curl -fsS "$app/api/health" >/dev/null 2>&1 && break; sleep 1; done
# "stopped": reached, key accepted, nothing linked. Otherwise it would say unreachable or not_configured.
answer=$(curl -sS -H "Cookie: $(cookie_for admin)" "$app/admin/whatsapp/connection")
echo "$answer"
grep -q '"state":"stopped"' <<<"$answer" || fail "The app does not reach WAHA"
[ "$(curl -s -H "X-Api-Key: $WAHA_API_KEY" "$waha/api/sessions?all=true")" = "[]" ] || fail "A session was made"
# It takes the settings for the bot as `config` in src/lib/whatsapp/waha.ts writes them. The session never starts.
session() { curl -s -X "$1" -H "X-Api-Key: $WAHA_API_KEY" -H 'content-type: application/json' "$waha/api/sessions$2" ${3:+--data "$3"}; }
quiet='{"ignore":{"status":true,"groups":true,"channels":true,"broadcast":true}}'
bot='{"ignore":{"status":true,"groups":false,"channels":true,"broadcast":true},"gows":{"storage":{"messages":false}},"webhooks":[{"url":"http://app:3000/api/whatsapp/incoming","events":["message"],"hmac":{"key":"test"},"retries":{"policy":"constant","delaySeconds":5,"attempts":24}}]}'
session POST "" "{\"name\":\"default\",\"start\":false,\"config\":$quiet}" >/dev/null
session PUT /default "{\"name\":\"default\",\"config\":$bot}" >/dev/null
kept=$(session GET /default)
session DELETE /default >/dev/null
jq -e --argjson bot "$bot" '.status == "STOPPED" and (.config | contains($bot))' <<<"$kept" >/dev/null || fail "WAHA does not take the settings for the bot: $kept"
echo "ok  WAHA runs, is private, and the app reaches it"
docker stats --no-stream --format '{{.Name}} {{.MemUsage}}'
