# Laporan Bulanan

Laporan bulanan kelompok: input, persetujuan KI, dan PDF.

Each kelompok fills in one report a month, its KI approves it, and desa sees all its kelompok side by side. There can be several desa, each with its own kelompok. The interface is in Bahasa Indonesia; code and docs are in English.

## Start it

With Docker:

```bash
docker compose up -d --build
```

Without Docker (Node 22 and pnpm), for development. It keeps its own Postgres in `.data/` and takes the next free ports, so several checkouts can run side by side:

```bash
pnpm install && pnpm dev:local
```

To try it as people will use it, build it first. Pages then open at once:

```bash
pnpm install && pnpm start:local
```

All three open on http://localhost:3100 with example data. The last two print the address if that port is taken, share the database in `.data/`, and stop with Ctrl+C.

`pnpm start:local --wifi` also lets a phone on the same Wi-Fi in, at the address it prints. Anyone on that network can then sign in with the demo password, so use it only on a network you trust.

### Demo accounts

The password is `contoh-saja` for all of them.

| User ID | Sees |
| --- | --- |
| `penerobos-sydney1-a` (also `-sydney2-a`, `-brisbane-a`, `-cairns-a`, `-hobart-a`, `-wellington-a`, `-auckland-a`, `-rarotonga-a`) | Own kelompok, fills in and sends |
| `ki-sydney1` and the same seven others, `wakilki-sydney1-a`, `wakilki-hobart-a` | Own kelompok, approves |
| `ku-sydney1` and the same seven others, `pku-sydney1`, `pengurus-sydney1` | Own kelompok, helps fill in |
| `ki-desatimur`, `wakilki-desatimur-a`, `ku-desatimur`, `pku-desatimur`, `penerobos-desatimur-a`, `pengurus-desatimur` | Every kelompok of Desa Timur, all the same |
| `admin` | Everything, plus accounts, desa and kelompok, deadlines, unlocking and the system lock |

`ku-auckland` shows the question asked at the first login. To start over, delete `.data/`, or run `docker compose down -v`.

## Commands

| Command | What it does |
| --- | --- |
| `pnpm check` | Lint, types, tests and build, the same as CI |
| `pnpm test` | Tests, on an in-memory Postgres |
| `pnpm db:generate --name <name>` | New migration after changing `src/lib/db/schema.ts` |
| `pnpm db:migrate`, `pnpm db:seed` | Migrate or seed the database in `DATABASE_URL` |
| `pnpm user:create --username admin --name "Admin"` | First admin on a new server. Prints a random password once |

While `pnpm dev:local` runs, http://localhost:3100/components shows every base component.

## WhatsApp and photos

- [docs/whatsapp.md](docs/whatsapp.md): linking a number, switching sending on, and what to do when it disconnects, in Indonesian and English. Sending is off until admin turns it on.
- [docs/foto.md](docs/foto.md): how photos are checked, how well that works, and how much memory it needs.

`pnpm dev:local` downloads the photo models once (about 200 MB) and uses a fake WhatsApp.

## PDFs

"Unduh PDF" opens the page people see in headless Chromium, with their own session, and prints it to A4 landscape. A PDF that goes out by WhatsApp is made the same way for its receiver, with a pass instead of a session: see [docs/whatsapp.md](docs/whatsapp.md). On your own computer this uses the installed Google Chrome; `CHROMIUM_PATH` picks another one. The Docker image contains Chromium. Two PDFs are made at a time, so allow about 1 GB of memory for the app. `scripts/check-pdf.sh` downloads and checks real PDFs from the running containers, and CI keeps them as the `pdf` artifact.

## On a server

[docs/deploy.md](docs/deploy.md) says what to rent, what it costs, and the steps in order. `docker-compose.yml` is only for your own computer; a server runs `docker-compose.prod.yml` through `deploy/laporan`.

- **Deploys:** merging to `main` goes live once CI has passed, but only after someone sets `DEPLOY_HOST`. Until then the Deploy workflow does nothing.
- **Demo data:** production sets `SEED_DEMO_DATA=never`. The app then does not start with a demo account in the database.
- **Backups:** the database and the uploaded files, every night and before every deploy.
- **The Server test workflow** does all of it on a virtual machine: setup, first start, an update, two failed updates, a restore and a reboot. It starts by itself only for changes to the server setup; for a risky migration, start it by hand.

Never put real passwords, the default password pattern, names or phone numbers in this repo. Admin fills in the pattern under Pengaturan, and it stays in the database.

To set up the real thing, sign in as admin and go down the list on the home page: Pengaturan (password pattern), Kelompok, Akun (one by one, or paste a list), Bulan (deadline and first month).
