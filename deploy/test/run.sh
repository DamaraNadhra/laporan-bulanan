#!/usr/bin/env bash
# Everything docs/deploy.md promises, on the machine from vm.sh. Used by CI.
#   OLD=<commit>  the version to deploy first; main before this change when empty
set -euo pipefail
cd "$(dirname "$0")/../.."

out=$PWD/tmp/server-test
site=https://laporan.localhost
month=$(TZ=Australia/Sydney date +%Y-%m)
mkdir -p "$out"
exec > >(tee "$out/run.log") 2>&1

step() { echo; echo "=== $* ($(date +%T), $(df -h --output=avail . | tail -n 1 | xargs) left here)"; }
ok() { echo "ok  $*"; }
fail() { echo "::error::$*"; exit 1; }
root() { timeout 300 ssh -n server-root "$@"; }
on() { timeout 600 ssh -n server "$@"; }
sql() { timeout 60 ssh server "docker exec -i laporan-postgres-1 psql -U laporan -d laporan -v ON_ERROR_STOP=1 -qAt" <<<"$1"; }
running() { on cat /opt/laporan/current/VERSION; }
trap 'timeout 60 ssh -n server-root "docker ps -a; docker logs --tail 80 laporan-app-1; free -m; df -h /; journalctl -u docker --no-pager | tail -40" >"$out/server.log" 2>&1 || true' EXIT

# Signs in by writing a session, so this does not depend on the login page.
as() {
  local token
  token=$(openssl rand -hex 32)
  sql "insert into sessions (token_hash, user_id, expires_at) select '$(printf %s "$token" | sha256sum | cut -d' ' -f1)', id, now() + interval '1 hour' from users where username = '$1'"
  echo "Cookie: laporan_session=$token"
}
web() { curl -sS --cacert "$out/ca.crt" --max-time 120 "$@"; }

# What must survive an update and a restore: the rows people made, and the files themselves.
fingerprint() {
  sql "select 'user', username, name, password_hash from users union all select 'report', kelompok_id::text, status::text, total_jamaah::text from reports union all select 'photo', storage_key, moderation::text, caption from report_photos union all select 'notulen', storage_key, title, size_bytes::text from notulen order by 1, 2, 3"
  root "cd /var/lib/docker/volumes/laporan_files/_data && find . -type f -print0 | sort -z | xargs -0 sha256sum"
}

# release <folder with a commit>: exactly what the Deploy workflow does, with the key it uses.
release() { (cd "$1" && timeout 900 deploy/ship.sh server-actions </dev/null); }
# change <from> <to> <message>: a copy of a version, to change and commit.
change() { git clone -q "$1" "$2" && git -C "$2" checkout -q -B test "$(git -C "$1" rev-parse HEAD)"; }
commit() { git -C "$1" add -A && git -C "$1" commit -qm "$2" && git -C "$1" rev-parse --short=12 HEAD; }
migration() {
  echo "$2" >"$1/drizzle/9999_uji.sql"
  jq '.entries += [{idx: (.entries | length), version: "7", when: ((.entries | map(.when) | max) + 1), tag: "9999_uji", breakpoints: true}]' "$1/drizzle/meta/_journal.json" >"$out/journal"
  mv "$out/journal" "$1/drizzle/meta/_journal.json"
}

step "Setting up the server"
setup() { ssh server-root bash -s -- "'$(cat ~/.ssh/actions.pub)'" laporan.localhost <deploy/setup-server.sh; }
setup >"$out/setup.log" 2>&1 || { tail -40 "$out/setup.log"; fail "setup-server.sh failed"; }
secrets=$(root sha256sum /opt/laporan/.env)
setup >>"$out/setup.log" 2>&1 || { tail -40 "$out/setup.log"; fail "setup-server.sh cannot run twice"; }
[ "$secrets" = "$(root sha256sum /opt/laporan/.env)" ] || fail "Running the setup again changed the secrets"
root "mkdir /opt/wa-leads"
if setup >"$out/refused.log" 2>&1; then fail "The setup ran on the wa-leads server"; fi
root "rmdir /opt/wa-leads"
ok "set up twice, and refused where wa-leads runs"
root "free -m; swapon --show; docker --version; docker compose version"

# laporan.localhost gets its certificate from Caddy itself. The machine has to trust that one, like it trusts Let's Encrypt.
root "docker volume create --label com.docker.compose.project=laporan --label com.docker.compose.volume=caddy_data laporan_caddy_data &&
  docker run -d --name ca -v laporan_caddy_data:/data caddy:2.11.9-alpine caddy file-server --domain laporan.localhost &&
  sleep 5 && docker cp ca:/data/caddy/pki/authorities/local/root.crt /usr/local/share/ca-certificates/caddy.crt &&
  docker rm -f ca && update-ca-certificates" || { root "docker logs ca"; fail "Caddy made no certificate"; }
root cat /usr/local/share/ca-certificates/caddy.crt >"$out/ca.crt"

git config --global user.name CI
git config --global user.email ci@example.invalid
versions=$(mktemp -d)
change "$PWD" "$versions/new"
old=${OLD:-HEAD^1}
# Before there was a server to deploy to: the first version that can be deployed.
git cat-file -e "$old:deploy/laporan" 2>/dev/null || old=$(git log --diff-filter=A --format=%H -- deploy/laporan | tail -n 1)
old=$(git rev-parse "$old^{commit}")
git clone -q "$PWD" "$versions/old" && { git -C "$versions/old" cat-file -e "$old" 2>/dev/null || git -C "$versions/old" fetch -q "$PWD" "$old"; } && git -C "$versions/old" checkout -q "$old"

step "First deploy: $(git log -1 --format='%h %s' "$old")"
release "$versions/old"
[ "$(running)" = "$(git rev-parse --short=12 "$old")" ] || fail "The wrong version runs"
[ "$(web -o /dev/null -w '%{http_code}' $site/api/health)" = 200 ] || fail "No answer over HTTPS"
web -o /dev/null -w '%{http_code} %{redirect_url}' http://laporan.localhost/ | grep -q "^308 $site/" || fail "http does not lead to https"
web -D - -o /dev/null $site/masuk | grep -i '^strict-transport-security' >/dev/null || fail "No HSTS header"
public=$(root "ss -Hltn" | awk '{print $4}' | grep -v '^127\.\|^\[::1\]' | sed 's/.*://' | sort -nu | xargs)
[ "$public" = "22 80 443" ] || fail "Open ports: $public"
root "ufw status" | grep -q "Status: active" || fail "The firewall is off"
ok "HTTPS works and only ports 22, 80 and 443 are open"
[ "$(sql "select (select count(*) from users) + (select count(*) from kelompok) + (select count(*) from reports)")" = 0 ] || fail "A new server should be empty"
[ "$(web -o /dev/null -w '%{http_code}' $site/komponen)" = 404 ] || fail "/komponen should not exist here"
ok "the new app is empty"

step "The first admin"
answer=$(on 'laporan admin admin "Admin Uji"')
first=${answer##*: }
[[ $first =~ ^[a-z0-9]{4}-[a-z0-9]{4}-[a-z0-9]{4}$ ]] || fail "No password printed"
if on 'laporan admin admin "Lagi"' 2>/dev/null; then fail "The same admin was made twice"; fi
pnpm exec tsx deploy/test/browser.ts "$out" "$first" "$(openssl rand -hex 8)"
seen=$(sql "select distinct ip from login_attempts")
[ -n "$seen" ] && [ "$seen" != 203.0.113.9 ] && [ "$seen" != unknown ] || fail "The login limit counts by a made-up address: $seen"
on 'laporan admin-reset admin' | grep -q "New password for admin" || fail "admin-reset failed"
ok "the login limit sees the real address, and an admin password can be reset"

step "Reports, photos, notulen, PDF, reminder, WhatsApp"
# The app opens in January 2027. Whatever month this runs in, it is one people can fill in.
# The version deployed first can be from before there were several desa.
column='' place='' none=''
if [ "$(sql "select to_regclass('desa') is not null")" = t ]; then
  sql "insert into desa (slug, name) values ('desa-uji', 'Desa Uji')"
  column=', desa_id' place=', (select id from desa)' none=', null::int'
fi
sql "insert into kelompok (slug, name, timezone$column) values ('uji-1', 'Uji 1', 'Australia/Sydney'$place), ('uji-2', 'Uji 2', 'Australia/Sydney'$place), ('uji-3', 'Uji 3', 'Australia/Sydney'$place);
insert into users (username, name, level, role, kelompok_id, password_hash, must_change_password, phone$column)
  select 'penerobos-' || slug, 'Penerobos ' || name, 'kelompok'::user_level, 'penerobos'::user_role, id, 'x', false, null$none from kelompok
  union all select 'imam-' || slug, 'KI ' || name, 'kelompok', 'ki', id, 'x', false, '61491570006'$none from kelompok where slug = 'uji-3'
  union all select 'pengurus-desa', 'Pengurus desa', 'desa', 'pengurus', null, 'x', false, null$place;
insert into settings (key, value) values ('firstMonth', '\"$month\"');
insert into periods (year, month, deadline_at) values (split_part('$month', '-', 1)::int, split_part('$month', '-', 2)::int, now() + interval '10 days') on conflict do nothing;
insert into reports (kelompok_id, period_id, status, total_jamaah, submitted_at) select k.id, p.id, 'submitted', 100, now() - interval '3 days' from kelompok k, periods p where k.slug = 'uji-3' and p.year || '-' || lpad(p.month::text, 2, '0') = '$month';
insert into report_events (report_id, type, from_status, to_status, revision, actor_id, created_at)
  select r.id, 'submitted', 'draft', 'submitted', 1, u.id, now() - interval '3 days' from reports r, users u where u.username = 'penerobos-uji-3'"

photo() { web -w '%{http_code} %{time_total}' -o "$out/answer" -H "$(as "penerobos-$1")" -H "Origin: $site" -H "x-nama: $(basename "$2")" --data-binary "@$2" "$site/laporan/$1/$month/foto"; }
[[ "$(photo uji-1 tests/fixtures/contoh.heic)" = 200* ]] || fail "Photo: $(cat "$out/answer")"
[ "$(sql "select moderation || ' ' || (moderation_detail->'scores'->'second'->>'gore' is not null) from report_photos")" = "approved true" ] || fail "The photo was not checked by the models"
web -fo "$out/laporan.pdf" -H "$(as penerobos-uji-1)" "$site/laporan/uji-1/$month/lembar/pdf"
pdfinfo "$out/laporan.pdf" | grep -Eq '^Pages: +2$' || fail "The PDF should have a page for the photo"
ok "a photo was checked and is in the PDF"

# Almost the limit of 25 MB, so this also shows that the proxy lets it through.
node -e 'const b=Buffer.alloc(24*1024*1024,32);b.write("%PDF-1.4\n");b.write("\nstartxref\n9\n%%EOF\n",b.length-19);fs.writeFileSync(process.argv[1],b)' "$out/notulen.bin"
notulen() { web -o "$out/answer" -w '%{http_code}' -H "$(as pengurus-desa)" -F "file=@$out/notulen.bin;type=application/pdf;filename=uji.pdf" -F type=pleno_desa_kelompok -F "year=${month%-*}" -F "month=$((10#${month#*-}))" -F "title=$1" "$site/api/notulen"; }
[ "$(notulen "Uji besar")" = 201 ] || fail "Notulen: $(cat "$out/answer")"
[ "$(head -c 3145728 /dev/zero | web -o /dev/null -w '%{http_code}' --data-binary @- $site/masuk)" = 413 ] || fail "The proxy lets large requests through elsewhere"
ok "a 24 MB notulen goes through, and nothing that large elsewhere"

for _ in $(seq 20); do
  reminder=$(sql "select status || ' ' || body from message_outbox where kind = 'remind_ki_waiting'")
  [[ $reminder = logged* ]] && break
  sleep 3
done
[[ $reminder = logged*"$site/laporan/uji-3/$month"* ]] || fail "The scheduler did not handle the reminder: $reminder"
ok "the scheduler made a reminder with the right link and, with sending off, only logged it"
for _ in $(seq 30); do on laporan status | tee "$out/status.log" | grep -q "WhatsApp: NOT_LINKED, sending off" && break; sleep 3; done
grep -q "WhatsApp: NOT_LINKED, sending off" "$out/status.log" || fail "$(cat "$out/status.log")"
if on "docker exec laporan-caddy-1 wget -qO- -T 3 http://waha:3000/" 2>/dev/null; then fail "Caddy can reach WAHA"; fi
if on "docker exec laporan-postgres-1 wget -qO- -T 3 http://1.1.1.1/" 2>/dev/null; then fail "Postgres can reach the internet"; fi
ok "WAHA answers the app and nobody else. No number is linked"

step "Tonight's backup"
root "grep nightly /etc/cron.d/laporan" | grep -q "deploy laporan backup nightly" || fail "No nightly backup planned"
on "rm -rf /opt/laporan/backups/*"
night=$(on "laporan backup nightly")
again=$(on "laporan backup nightly")
[ "$(on "cd /opt/laporan && stat -c %i $night/files/notulen/* | sort")" = "$(on "cd /opt/laporan && stat -c %i $again/files/notulen/* | sort")" ] || fail "A second backup stores the same files again"
on "laporan restore-check $night"
before=$(fingerprint)
ok "backed up, and the same files take no space twice"

step "An update with a migration, while someone uses the app"
new=$versions/new
migration "$new" 'create table "uji_deploy" ("id" integer primary key);'
version=$(commit "$new" "An update with a migration")
while true; do web -o /dev/null -w '%{http_code} %{time_total}\n' $site/api/health || echo "000 0"; sleep 0.3; done >"$out/during.log" 2>&1 &
visitor=$!
release "$new"
kill $visitor
[ "$(running)" = "$version" ] || fail "The new version does not run"
[ "$(sql "select to_regclass('uji_deploy') is not null")" = t ] || fail "The migration did not run"
[ "$(fingerprint)" = "$before" ] || fail "The update changed data: $(diff <(echo "$before") <(fingerprint))"
on "ls /opt/laporan/backups" | grep -q '^deploy-' || fail "No backup before the update"
errors=$(grep -vc '^200 ' "$out/during.log" || true)
ok "updated from $(git rev-parse --short "$old") to $version. Of $(wc -l <"$out/during.log") requests meanwhile, $errors failed. The longest wait was $(sort -k2 -n "$out/during.log" | tail -n 1 | cut -d' ' -f2) s"

step "An update that does not start"
change "$new" "$versions/broken"
echo 'CMD ["node", "-e", "console.log(\"This version is broken on purpose\"); setInterval(() => {}, 1000)"]' >>"$versions/broken/Dockerfile"
commit "$versions/broken" "Broken on purpose" >/dev/null
if release "$versions/broken"; then fail "The broken version counts as deployed"; fi
[ "$(running)" = "$version" ] && [ "$(web -o /dev/null -w '%{http_code}' $site/api/health)" = 200 ] || fail "The app did not come back"
[ "$(fingerprint)" = "$before" ] || fail "Going back changed data"
ok "the previous version runs again"

step "An update with a failing migration"
change "$new" "$versions/failing"
echo 'select broken_on_purpose;' >"$versions/failing/drizzle/9999_uji.sql"
jq '(.entries[-1].when) += 1' "$versions/failing/drizzle/meta/_journal.json" >"$out/journal" && mv "$out/journal" "$versions/failing/drizzle/meta/_journal.json"
commit "$versions/failing" "A failing migration" >/dev/null
started=$(on "docker inspect -f '{{.State.StartedAt}}' laporan-app-1")
if release "$versions/failing"; then fail "The failing migration counts as deployed"; fi
[ "$(running)" = "$version" ] && [ "$(on "docker inspect -f '{{.State.StartedAt}}' laporan-app-1")" = "$started" ] || fail "The running app was touched"
ok "the running version was not touched"

step "Everything is lost, and comes back from the backup"
sql "insert into settings (key, value) values ('whatsappSending', 'true') on conflict (key) do update set value = 'true'"
sql "delete from report_photos; delete from notulen; update reports set total_jamaah = 1; update users set name = 'Hilang', password_hash = 'y'"
root "find /var/lib/docker/volumes/laporan_files/_data -type f -delete"
[ "$(fingerprint)" != "$before" ] || fail "Nothing was lost"
on "laporan restore $night --yes"
[ "$(fingerprint)" = "$before" ] || fail "The restore is not the same: $(diff <(echo "$before") <(fingerprint))"
[ "$(sql "select to_regclass('uji_deploy') is not null")" = t ] || fail "The old backup was not migrated"
id=$(sql "select min(id) from report_photos")
[ "$(web -o /dev/null -w '%{http_code} %{content_type}' -H "$(as penerobos-uji-1)" "$site/foto/$id")" = "200 image/jpeg" ] || fail "The photo does not open"
[[ "$(photo uji-2 tests/fixtures/contoh.heic)" = 200* ]] || fail "No new photos after a restore: $(cat "$out/answer")"
safety=$(on "ls -d /opt/laporan/backups/before-restore-*")
sending=$(on "laporan restore $safety --yes")
grep -q "WhatsApp sending is now off" <<<"$sending" || fail "A restore keeps sending on"
[ "$(sql "select value from settings where key = 'whatsappSending'")" = false ] || fail "Sending is still on"
on "laporan restore $night --yes" >/dev/null
ok "restored, with every row and file as before"

step "The KI's signature comes back too"
sql "update reports set status = 'approved', approved_at = now() where kelompok_id = (select id from kelompok where slug = 'uji-3');
insert into report_signatures (report_id, revision, approved_at, signed_by, signer_name, signature)
  select r.id, r.revision, r.approved_at, u.id, u.name, '[[100, 250, 900, 260]]' from reports r join kelompok k on k.id = r.kelompok_id, users u where k.slug = 'uji-3' and u.username = 'imam-uji-3'"
signed() { web -f -H "$(as penerobos-uji-3)" "$site/laporan/uji-3/$month/lembar" | grep -c 'M100 250L900 260'; }
[ "$(signed)" != 0 ] || fail "The report does not show the signature"
row=$(sql "select * from report_signatures")
with=$(on "laporan backup signed")
sql "delete from report_signatures"
[ "$(signed || true)" = 0 ] || fail "The signature is still there"
on "laporan restore $with --yes" >/dev/null
[ "$(sql "select * from report_signatures")" = "$row" ] && [ "$(signed)" != 0 ] || fail "The signature did not come back"
on "laporan restore $night --yes" >/dev/null
ok "a signature is in the backup, and under its report after a restore"

step "Demo accounts"
hash=$(pnpm exec tsx -e 'import("./src/lib/auth/password").then(async (m) => console.log(await m.hashPassword("contoh-saja")))')
sql "insert into users (username, name, level, password_hash) values ('demo', 'Contoh Admin', 'admin', '$hash')"
demo=$(on "laporan backup demo")
if on "laporan restore $demo --yes"; then fail "A backup with demo accounts was restored"; fi
[ "$(web -o /dev/null -w '%{http_code}' $site/api/health)" = 200 ] || fail "The app stopped"
on "laporan restart app"
sleep 15
[ "$(web -m 5 -o /dev/null -w '%{http_code}' $site/api/health || true)" != 200 ] || fail "The app runs with a demo account"
sql "delete from users where username = 'demo'"
ok "the app does not start with a demo account, nor restores one"

step "A reboot"
root reboot || true
sleep 20
for _ in $(seq 60); do [ "$(web -m 5 -o /dev/null -w '%{http_code}' $site/api/health 2>/dev/null || true)" = 200 ] && break; sleep 3; done
[ "$(fingerprint)" = "$before" ] || fail "The reboot changed data"
for _ in $(seq 20); do on "laporan check" && break; sleep 6; done
on "laporan check" || fail "Something is wrong after the reboot"
ok "everything comes back by itself"

step "Memory and speed under load"
pnpm exec tsx deploy/test/photos.ts "$out"
for quality in 60 50 40 30 20; do
  heif-enc -q $quality "$out/besar.jpg" -o "$out/besar.heic" >/dev/null
  [ "$(stat -c %s "$out/besar.heic")" -gt 10000000 ] || break
done
ls -la "$out"/besar.*
idle=$(on "free -m" | awk '/^Mem/ {print $7}')
ssh server 'cat >load.sh' <<'EOF'
while [ ! -e load.stop ]; do free -m | awk '/^Mem/ {m = $7} /^Swap/ {print "machine", m, $3}'; sleep 0.5; done &
while [ ! -e load.stop ]; do docker stats --no-stream --format '{{.Name}} {{.MemUsage}}'; done
wait
EOF
ssh -n server "timeout 600 bash load.sh" >"$out/load.log" 2>&1 &
sampler=$!
sleep 5
pdfs() { for _ in 1 2 3 4; do web -fo /dev/null -w 'pdf %{time_total}\n' -H "$(as penerobos-uji-1)" "$site/laporan/uji-1/$month/lembar/pdf"; done; }
{
  for _ in 1 2 3; do echo "jpeg $(photo uji-1 "$out/besar.jpg")"; done >"$out/t1" & a=$!
  for _ in 1 2 3; do echo "heic $(photo uji-2 "$out/besar.heic")"; done >"$out/t2" & b=$!
  pdfs >"$out/t3" & c=$!
  pdfs >"$out/t4" & d=$!
  notulen "Uji beban" >/dev/null & f=$!
  for p in $a $b $c $d $f; do wait "$p" || true; done
}
on "touch load.stop"
wait $sampler
cat "$out"/t[1-4]
# Told at the very end, so the last step still runs.
heavy=$(grep -hEv '^(jpeg|heic) 200 |^pdf ' "$out"/t[1-4] || true)
heavy+=$(root "dmesg" | grep -i "out of memory" || true)
{
  echo "### Memory on a server with $(root "free -m" | awk '/^Mem/ {print $2}') MB and 2 processors"
  echo
  echo "| | |"
  echo "| --- | --- |"
  echo "| Free when idle | $idle MB |"
  echo "| Least free under load | $(awk '$1 == "machine" && (min == "" || $2 < min) {min = $2} END {print min}' "$out/load.log") MB |"
  echo "| Most swap used | $(awk '$1 == "machine" && $3 > max {max = $3} END {print max + 0}' "$out/load.log") MB |"
  for name in app waha postgres caddy; do
    echo "| Most used by $name | $(awk -v n="laporan-$name-1" '$1 == n {v = $2 + 0; if ($2 ~ /GiB/) v *= 1024; if (v > max) max = v} END {printf "%d", max}' "$out/load.log") MB |"
  done
  echo "| Seconds for a 48 megapixel JPEG | $(awk '$1 == "jpeg" {printf "%.0f ", $3}' "$out/t1") |"
  echo "| Seconds for a 48 megapixel HEIC | $(awk '$1 == "heic" {printf "%.0f ", $3}' "$out/t2") |"
  echo "| Seconds for a PDF | $(awk '{printf "%.0f ", $2}' "$out/t3" "$out/t4") |"
  echo "| Disk used | $(root "df -h --output=used /" | tail -n 1 | xargs) |"
} | tee "$out/memory.md"

step "Going back by hand"
before=$(fingerprint)
on "laporan rollback"
[ "$(running)" = "$(git rev-parse --short=12 "$old")" ] || fail "The previous version does not run"
[ "$(web -o /dev/null -w '%{http_code}' $site/api/health)" = 200 ] || fail "No answer after going back"
[ "$(fingerprint)" = "$before" ] || fail "Going back changed data"
ok "the version before runs again"
[ -z "$heavy" ] || fail "Too much at once for this server: $heavy"
echo
echo "All of it works."
