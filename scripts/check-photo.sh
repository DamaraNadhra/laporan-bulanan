#!/usr/bin/env bash
# Uploads a photo to the app started by docker compose, with demo data, and checks that the models really looked at it.
# The photo then has to be in the PDF, on a page of its own. Needs pdfinfo and pdftoppm; the PDF stays in the folder given as $1.
# Used by CI, because a missing file in the image would only show as "every photo waits for admin".
set -euo pipefail
cd "$(dirname "$0")/.."

out=${1:-tmp/pdf}
mkdir -p "$out"
app=${APP_URL:-http://localhost:3100}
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

month=$(sql "select p.year || '-' || lpad(p.month::text, 2, '0') from reports r join periods p on p.id = r.period_id join kelompok k on k.id = r.kelompok_id where k.slug = 'brisbane' and r.status = 'draft' order by p.year desc, p.month desc limit 1")
[ -n "$month" ] || fail "Brisbane has no open example report"

answer=$(curl -sS --max-time 90 -H "Cookie: $(cookie_for penerobos-brisbane)" -H "Origin: $app" -H "x-nama: contoh.heic" --data-binary @tests/fixtures/contoh.heic "$app/reports/brisbane/$month/photos")
echo "$answer"
result=$(sql "select moderation || ' ' || coalesce(moderation_reason, '-') || ' ' || (moderation_detail->'scores'->'second'->>'gore' is not null) from report_photos order by id desc limit 1")
[ "$result" = "approved - true" ] || fail "The photo ended as: $result"

id=$(sql "select max(id) from report_photos")
code() { curl -sS -o /dev/null -w '%{http_code} %{content_type}' -H "Cookie: $(cookie_for "$1")" "$app/photos/$id"; }
[ "$(code imam-brisbane)" = "200 image/jpeg" ] || fail "The KI cannot open the photo: $(code imam-brisbane)"
[[ "$(code imam-sydney-1)" = 404* ]] || fail "Another kelompok can open the photo"
curl -fsS --max-time 60 -H "Cookie: $(cookie_for penerobos-brisbane)" "$app/reports/brisbane/$month/sheet/pdf" -o "$out/brisbane-foto.pdf"
pdfinfo "$out/brisbane-foto.pdf" | grep -Eq '^Pages: +2$' || fail "The PDF should have a page for the photo"
[ "$(pdfinfo -l 2 "$out/brisbane-foto.pdf" | grep -Ec ' size: +84[12][0-9.]* x 59[45]')" = 2 ] || fail "The pages are not A4 landscape"
pdfimages -list "$out/brisbane-foto.pdf" | grep -q ' 320 *200 ' || fail "The photo is not in the PDF"
pdftoppm -r 80 -png "$out/brisbane-foto.pdf" "$out/brisbane-foto"

echo "ok  photo converted from HEIC, checked, private, and in the PDF"
docker stats --no-stream --format '{{.Name}} {{.MemUsage}}'
