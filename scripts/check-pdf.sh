#!/usr/bin/env bash
# Downloads real PDFs from the app started by docker compose, with demo data, and checks them. Used by CI.
# Needs pdfinfo, pdftotext, pdffonts and pdftoppm (poppler-utils). The files stay in the folder given as $1.
set -euo pipefail

out=${1:-tmp/pdf}
app=${APP_URL:-http://localhost:3100}
mkdir -p "$out"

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

# download <user> <path> <file> <pages> <text that must be in it>
download() {
  local file="$out/$3" cookie
  cookie=$(cookie_for "$1")
  curl -fsS --max-time 60 -H "Cookie: $cookie" "$app$2" -o "$file"
  [ "$(head -c 5 "$file")" = "%PDF-" ] || fail "$3 is not a PDF"
  pdfinfo "$file" | grep -Eq "^Pages: +$4$" || fail "$3 should have $4 pages: $(pdfinfo "$file" | grep Pages)"
  # Every page is A4 on its side, 297 by 210 mm.
  pdfinfo -l 99 "$file" | awk '/^Page +[0-9]+ size:/ {n++; if ($4 < 841 || $4 > 843 || $6 < 594 || $6 > 596) bad = 1} END {exit bad || !n}' || fail "$3 is not A4 landscape"
  pdffonts "$file" | grep -q Atkinson || fail "$3 does not use our font"
  pdftotext -layout "$file" - | grep -q "$5" || fail "$3 does not contain: $5"
  pdftoppm -r 80 -png "$file" "${file%.pdf}"
  echo "ok  $3"
}

# status <user> <path> <expected status>
status() {
  local cookie code
  cookie=$(cookie_for "$1")
  code=$(curl -sS -o /dev/null -w '%{http_code}' -H "Cookie: $cookie" "$app$2")
  [ "$code" = "$3" ] || fail "$1 got $code instead of $3 for $2"
  echo "ok  $3 for $1 at $2"
}

# The month of the example report the KI has approved.
month=$(sql "select p.year || '-' || lpad(p.month::text, 2, '0') from reports r join periods p on p.id = r.period_id where r.status = 'approved' order by p.year desc, p.month desc limit 1")

download penerobos-sydney-2 "/laporan/sydney-2/$month/lembar/pdf" sydney-2.pdf 1 "Disetujui KI"
# The name stands under the signature, on this report only.
ki=$(sql "select name from users where username = 'imam-sydney-2'")
pdftotext "$out/sydney-2.pdf" - | grep -qF "$ki" || fail "sydney-2.pdf has no signature"
if pdftotext "$out/sydney-2.pdf" - | grep -q DRAF; then fail "The approved report says DRAF"; fi
pdftotext "$out/sydney-2.pdf" - | grep -qF "Jumlah jamaah" || fail "sydney-2.pdf does not contain: Jumlah jamaah"
# 90% was typed. 58 of 64 people is 91%, which must not show anywhere.
if pdftotext "$out/sydney-2.pdf" - | grep -q "91%"; then fail "The report works infaq out from rounded people"; fi
download ku-sydney-1 "/laporan/sydney-1/$month/lembar/pdf" sydney-1-draf.pdf 1 "DRAF - belum disetujui KI"
download pengurus-desa-timur "/laporan/sydney-2/$month/lembar/pdf" sydney-2-desa.pdf 1 "Disetujui KI"
download pengurus-desa-timur "/desa/$month/laporan/pdf" desa.pdf 1 "Desa Timur"
download pengurus-desa-timur "/desa/$month/laporan/per-bagian/pdf" desa-per-bagian.pdf 7 "Halaman 7 dari 7"

# Over three months: the last one of the example data and the two before it.
from=$(date -u -d "$month-01 -2 months" +%Y-%m)
download penerobos-sydney-2 "/laporan/sydney-2/periode/${from}_$month/pdf" sydney-2-periode.pdf 1 "3 dari 3 bulan disetujui KI"
download pengurus-desa-timur "/desa/periode/${from}_$month/pdf" desa-periode.pdf 3 "laporan sudah disetujui KI"
for file in sydney-2-periode desa-periode; do
  pdftotext "$out/$file.pdf" - | grep -q "Laporan lainnya" || fail "$file.pdf has no Laporan lainnya"
done
# The graphs are in the reports over several months, and not on the one-page reports of one month.
for file in sydney-2-periode desa-periode; do
  pdftotext "$out/$file.pdf" - | grep -q "Perkembangan per bulan" || fail "$file.pdf has no graphs"
done
pdftotext "$out/desa-periode.pdf" - | grep -q "Perbandingan kelompok" || fail "desa-periode.pdf does not compare the kelompok"
# The same words on every report.
for file in sydney-2 sydney-2-periode desa desa-per-bagian desa-periode; do
  for text in "Update pembangunan" "Usulan / pertanyaan" "Belum ada."; do
    pdftotext "$out/$file.pdf" - | grep -qF "$text" || fail "$file.pdf does not contain: $text"
  done
done
for file in sydney-1-draf sydney-2-periode desa desa-per-bagian desa-periode; do
  if pdftotext "$out/$file.pdf" - | grep -qE "$ki|Contoh KI"; then fail "$file.pdf has a signature"; fi
done
status penerobos-sydney-1 "/desa/periode/${from}_$month/pdf" 404
status penerobos-sydney-1 "/laporan/sydney-2/periode/${from}_$month/pdf" 404

status penerobos-sydney-1 "/laporan/sydney-2/$month/lembar/pdf" 404
status penerobos-sydney-1 "/desa/$month/laporan/pdf" 404
status penerobos-sydney-1 "/desa/$month/laporan/per-bagian/pdf" 404
status pengurus-desa-timur "/laporan/sydney-1/$month/lembar/pdf" 307

# The fullest report possible still fits on one page.
sql "delete from report_bullets where report_id = (select r.id from reports r join kelompok k on k.id = r.kelompok_id where k.slug = 'sydney-2' order by r.id desc limit 1);
insert into report_bullets (report_id, section, position, body)
select r.id, s.section, n, left(repeat('Pemanas ruangan belum selesai diperbaiki karena tukangnya baru bisa datang. ', 4), 200)
from (select r.id from reports r join kelompok k on k.id = r.kelompok_id where k.slug = 'sydney-2' order by r.id desc limit 1) r,
  unnest(enum_range(null::bullet_section)) s(section), generate_series(1, 5) n;
update reports set usulan_none = false, absensi_remarks = left(repeat('Banyak yang mudik dan kembali awal bulan. ', 20), 500), infaq_remarks = left(repeat('Sebagian infaq masuk bulan depan. ', 20), 500), sensus_remarks = left(repeat('Ada keluarga yang baru pindah. ', 20), 500)
where id = (select r.id from reports r join kelompok k on k.id = r.kelompok_id where k.slug = 'sydney-2' order by r.id desc limit 1)"
sql "update report_bullets set body = 'السلام عليكم 😀' where position = 1 and section = 'usulan' and report_id = (select r.id from reports r join kelompok k on k.id = r.kelompok_id where k.slug = 'sydney-2' order by r.id desc limit 1)"
download penerobos-sydney-2 "/laporan/sydney-2/$month/lembar/pdf" sydney-2-penuh.pdf 1 "Disetujui KI"
pdffonts "$out/sydney-2-penuh.pdf" | grep -qi "noto.*arab" || fail "Arabic text has no font"
pdffonts "$out/sydney-2-penuh.pdf" | grep -qi "emoji" || fail "Emoji have no font"
