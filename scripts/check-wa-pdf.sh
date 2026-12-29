#!/usr/bin/env bash
# The production image makes the PDF of an approved report by itself and hands it over, to a fake WhatsApp server. Used by CI.
# Nothing here can reach WhatsApp. Needs pdfinfo and pdftotext; the PDFs stay in the folder given as $1.
set -euo pipefail
cd "$(dirname "$0")/.."

out=${1:-tmp/pdf}
mkdir -p "$out"
app=${APP_URL:-http://localhost:3100}
sql() { docker compose exec -T postgres psql -U laporan -d laporan -qtAc "$1"; }
fail() { echo "::error::$1"; docker compose logs --tail 60 app; exit 1; }

image=$(sed -n 's/^FROM \(node:[^ ]*\) AS base$/\1/p' Dockerfile)
network=$(docker inspect -f '{{range $name, $_ := .NetworkSettings.Networks}}{{$name}}{{end}}' "$(docker compose ps -q app)")
docker run -d --rm --name fake-waha --network "$network" -p 127.0.0.1:3190:3000 -v "$PWD/scripts:/scripts:ro" "$image" node /scripts/fake-waha-server.mjs >/dev/null
trap 'docker rm -f fake-waha >/dev/null 2>&1 || true' EXIT
fake() { curl -fsS "http://127.0.0.1:3190/fake$1"; }
for _ in $(seq 30); do fake "" >/dev/null 2>&1 && break; sleep 1; done
fake "" >/dev/null || fail "The fake WhatsApp server did not start"

WAHA_URL=http://fake-waha:3000 WAHA_API_KEY=fake-key docker compose up -d --wait --wait-timeout 120 app

# The example report the KI approved last, and the notices of that approval as the app writes them.
report=$(sql "select r.id from reports r join kelompok k on k.id = r.kelompok_id where k.slug = 'sydney-2' and r.status = 'approved' order by r.id desc limit 1")
event=$(sql "select id from report_events where report_id = $report order by id desc limit 1")
desa=$(sql "select id from users where level = 'desa' and active order by id limit 1")
# Midday for these people, whenever CI runs: at night the app would wait. Desa is on Sydney time, so desa gets no message here.
hour=$((10#$(date -u +%H)))
shift=$((12 - hour))
zone=$([ "$shift" -ge 0 ] && echo "Etc/GMT-$shift" || echo "Etc/GMT+$((-shift))")
sql "update kelompok set timezone = '$zone' where slug in ('sydney-2', 'brisbane')"
sql "insert into settings (key, value, updated_at) values ('whatsappSending', 'true', now() - interval '1 minute') on conflict (key) do update set value = 'true', updated_at = now() - interval '1 minute'"
# No reminder falls due while this runs, whatever the date.
sql "update periods set deadline_at = now() + interval '20 days' where deadline_at > now()"
sql "delete from message_outbox"
before=$(docker compose exec -T app sh -c 'find /data /tmp -name "*.pdf" | wc -l' | tr -d ' ')
queue() { sql "insert into message_outbox (key, kind, to_user_id, to_phone, body, report_id) select '$1:event-$event:user-' || id || '$3', '$1', id, coalesce(phone, '61491570110'), 'Percobaan', $report from users where username = '$2'"; }
queue approved penerobos-sydney-2 ""
queue approved imam-sydney-2 ""
# The same kelompok over three months, asked for by its KI.
month=$(sql "select p.year || '-' || lpad(p.month::text, 2, '0') from reports r join periods p on p.id = r.period_id where r.id = $report")
range="$(date -u -d "$month-01 -2 months" +%Y-%m)_$month"
sql "insert into message_outbox (key, kind, to_user_id, to_phone, body) select 'own_period:kelompok-' || kelompok_id || ':range-$range:user-' || id || ':ask-1', 'own_period', id, phone, 'Percobaan' from users where username = 'imam-sydney-2'"
# Someone of another kelompok, as if a notice were made for the wrong person. It must never leave.
sql "update users set phone = '61491570110' where username = 'penerobos-brisbane'"
queue own_report penerobos-brisbane ":ask-1"

for _ in $(seq 60); do
  [ "$(sql "select count(*) from message_outbox where status in ('pending', 'unknown')")" = 0 ] && break
  sleep 2
done
sleep 25 # One more round of the scheduler: nothing may go out twice.
sql "select kind, to_user_id, status, attempts, coalesce(last_error, '-') from message_outbox order by id"
[ "$(sql "select string_agg(status::text, ' ' order by id) from message_outbox")" = "sent sent sent logged" ] || fail "The messages did not end as three times sent, then logged"
sent=$(fake "")
echo "$sent"
[ "$(grep -o '"chatId"' <<<"$sent" | wc -l | tr -d ' ')" = 3 ] || fail "Not exactly three messages went out"
grep -q '61491570110' <<<"$sent" && fail "A PDF went to someone of another kelompok"

for n in 1 2 3; do
  fake "/file/$n" >"$out/whatsapp-$n.pdf"
  # Over three months the text may go on: check-pdf.sh leaves one of them with every field full.
  pdfinfo "$out/whatsapp-$n.pdf" | grep -Eq "^Pages: +$([ "$n" = 3 ] && echo '[1-3]' || echo 1)$" || fail "PDF $n has the wrong number of pages"
  pdfinfo "$out/whatsapp-$n.pdf" | grep -Eq '^Page size: +84[12][0-9.]* x 59[45]' || fail "PDF $n is not A4 landscape"
  pdffonts "$out/whatsapp-$n.pdf" | grep -q Atkinson || fail "The PDF does not use our font"
  expected=$([ "$n" = 3 ] && echo "3 dari 3 bulan disetujui KI" || echo "Disetujui KI")
  pdftotext -layout "$out/whatsapp-$n.pdf" - | grep -q "$expected" || fail "PDF $n does not say: $expected"
  if pdftotext "$out/whatsapp-$n.pdf" - | grep -q DRAF; then fail "The PDF says DRAF"; fi
done

# The page is still closed to anyone without a login, also with a made-up pass.
for page in "/laporan/sydney-2/$month/lembar" "/laporan/sydney-2/$month/lembar/pdf" "/desa/$month/laporan" "/laporan/sydney-2/periode/$range" "/laporan/sydney-2/periode/$range/pdf" "/desa/periode/$range"; do
  code=$(curl -sS -o /dev/null -w '%{http_code}' -H "Cookie: laporan_cetak=$(openssl rand -hex 32)" "$app$page")
  [ "$code" = 307 ] || fail "$page answered $code without a login"
done
# Nothing of it was kept in the container.
[ "$(docker compose exec -T app sh -c 'find /data /tmp -name "*.pdf" | wc -l' | tr -d ' ')" = "$before" ] || fail "A PDF was left on disk"
sql "update settings set value = 'false', updated_at = now() where key = 'whatsappSending'"
echo "ok  the PDF was made without a login, handed over once each, and is not reachable"
