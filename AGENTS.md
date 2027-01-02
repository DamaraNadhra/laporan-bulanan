# Working in this repo

Next.js App Router, TypeScript, Drizzle, Postgres. This Next.js is newer than most training data: check `node_modules/next/dist/docs/` before using an API you are not sure of.

Run `pnpm dev:local` to start (no Docker needed) and `pnpm check` before you push. Demo accounts are in README.md. Read DESIGN.md before touching the interface.

## Structure

| Path | Holds |
| --- | --- |
| `src/app/` | Pages, with their own `actions.ts` and `*.module.css` |
| `src/components/ui/` | Base components, shown at `/components` in development |
| `src/components/paper/` | A4 landscape pages, the same on screen and in the PDF |
| `src/lib/pdf-response.ts` | Any page made of `Paper` as a PDF download |
| `src/components/report/` | The report page of one month, its form (`fill/`), and the queue that saves it |
| `src/lib/permissions.ts` | Every rule about who may see or do what |
| `src/lib/report/` | Pure functions: calculations, warnings, progress, state changes. No database |
| `src/lib/data/` | Reading and writing, always with a `viewer` |
| `src/lib/auth/` | Login, sessions, passwords |
| `src/lib/settings.ts` | Settings with their defaults |
| `src/lib/storage.ts` | Uploaded files on disk |
| `src/lib/accounts/` | User IDs, phone numbers and pasted account lists. No database |
| `src/lib/db/schema.ts` | All tables |

## Rules

- Start every page, action and route handler with `requireViewer()`. Pass the viewer to functions in `src/lib/data/`; do not query `reports` from a page.
- Ask `permissions.ts` who may do something. If a rule is missing, add it there with a test. Put `kelompokScope()` in every list query with a kelompok column.
- Change a report only through `saveReport`, `editReport` and `changeReport`. They check permission and state, lock the row, and write the history. The form uses `editReport`, which never overwrites what someone else typed meanwhile.
- `printable: true` in `requireViewer()` is only for pages that go out as a PDF by WhatsApp. It lets our own Chromium in with a pass (`src/lib/auth/print-pass.ts`). Never add it to an action or an admin page.
- Addresses are English and come from `src/lib/routes.ts`, also the values in a query (`ITEM_PARAM`, `NOTULEN_PARAM`). WhatsApp messages and bookmarks keep the old ones: to move a page, add a line to `src/lib/old-routes.ts`, and never take one away. `src/proxy.ts` leads them on and opens nothing.
- Where a photo or a PDF is sent also stands in the Caddy limits in `docker-compose.prod.yml`. A new address there without its limit refuses anything over 2 MB.
- A page people open from a link passes its address to `requireViewer({ returnTo })`, so they land there after logging in.
- `ReportView.figures` is null when desa looks at a report the KI has not approved. Show the status instead; do not fetch the figures another way.
- Start admin pages and actions with `requireAdmin()` or `change()` from `src/app/admin/access.ts`.
- Record what admin changes with `record()` from `src/lib/data/history.ts`, in the same transaction. No passwords or phone numbers in it.
- User IDs come from `nextUsername` in `src/lib/accounts/username.ts`: role, place without dashes, then a letter. Penerobos and Wakil KI have one from the first (`penerobos-sydney1-a`), the others from the second person on (`ki-sydney1`, `ki-sydney1-b`). An older ID keeps working until the role or place changes.
- The KI always decides about a report. A Wakil KI does once a penerobos has passed it to him (`reports.passed_to`), in the order of `approvalLine` in `src/lib/data/wakil.ts`, and the first to decide settles it. Every sending starts with the KI again. Ask `decidesNow()` about a report, and `decides()` only for what someone's role ever does, never `role === "ki"`.
- Every role exists in a kelompok and in a desa. In a desa they all see the same, and nobody gets messages about reports: check the level too, or ask `getsReportMessages()`.
- A file is served only by a route that asks `permissions.ts`, never from `public/`.
- `ITEMS` are the six items a report needs. "Laporan lainnya" (`EXTRA_ITEM`) is optional: it never counts, nobody is reminded of it, and it shows only when filled in. Use `itemsToRead()` for a report to read.
- The KI's approval is final: an approved report is locked at once, and only admin can open it again. It then goes to the KI once more. Approving takes his signature (`src/lib/report/signature.ts`, stored by `changeReport`), which counts for that version only. Read it with `getSheet`, never put it in a log or an error, and never offer an earlier one for use again. Read the state from `reportState()` or `ReportView.state`.
- Desa pages and totals use approved reports only: `getDesaMonth` in `src/lib/data/desa.ts`. The order and columns of the desa report per item are the `PAGES` list in `src/app/desa/[month]/report/desa-report.tsx`; the one-page form is `desa-sheet.tsx`.
- What a desa adds to an approved report after the musyawarah is in `desa_additions`, never in the report: `src/lib/data/desa-additions.ts`. It shows only on desa pages and their PDFs for one month, always marked `ADDED_BY_DESA` with its kelompok, and only while the report is approved. The kelompok's own report, signature and PDF never change through it.
- People type percentages, and headcounts are rounded from them. Never work a percentage out from a headcount: one report shows what was typed, and several are weighed by their people (`desaTotals` in `src/lib/report/calc.ts`). "Kelancaran absensi/sambung" is hadir plus terlambat: `kelancaran`, in the same file. Points of several reports in one list, with any label in brackets: `mergePoints` in `src/lib/report/merged-points.ts`.
- Comparisons with an earlier month use approved reports only: `earlierReports` in `src/lib/report/compare.ts`, `getSheet` and `getDesaMonth`. The words for a change (`naik 1 (0,7%) dari Februari`) all come from `compare.ts`.
- Over several months absensi and infaq add up, with each month's percentages weighed by its people. Sensus never does: it is the last approved month of each kelompok, compared with the month before the period. See `periodTotals`.
- Do not link to a `/pdf` address with `next/link`: it prefetches, which makes the PDF. Use `PdfLink`, or `PdfChoices` where people can also have it sent to their own WhatsApp.
- Show times in the kelompok's timezone. Months and deadlines use Sydney time (`src/lib/time.ts`).
- Every text of the app is in two languages, side by side: `t("Simpan", "Save")`. See "Texts in two languages" below. Labels used in more than one place are in `src/lib/labels.ts`.
- No real names, phone numbers, passwords or password pattern anywhere in the repo.
- Another kelompok's data answers 404, not 403. So does another desa's.
- There can be several desa. A kelompok, a desa account and a notulen each belong to one. Put `desaScope()` in every list query with a desa column. Admin's lists hold every desa: use `listDesaReports` for the reports of one. Never write a desa's name in the code: the name and kelompok of one desa come from `getDesa` in `src/lib/data/desa.ts`.
- Make links between desa pages with `link` from `src/app/desa/load.ts`, which keeps the desa admin chose (`?desa=desa-timur`, only when there are several).
- Until the right code is typed, nothing about a forgotten password (`src/lib/auth/reset.ts`, `src/app/forgot-password/`) may tell whether the account exists: not the words, not the time it takes. The code itself goes in no log, error, address or stored message.
- The system lock stops every change by anyone but admin. Start a function that changes reports, photos or notulen with `assertUnlocked()` from `src/lib/settings.ts`, and hide its button with `account.lock` or `lockFor()`. Reading never asks.
- An account can be in use, blocked (`blockedAt`, temporary, keeps its user ID) or deregistered (`active` false, frees its user ID).

## Texts in two languages

Indonesian is the default. The flag button (`LanguageButton`) stores the choice with the account, and in a cookie for pages without one. `pnpm test` fails on a text that has only one language (`tests/texts.test.ts`), and says where it is.

- In a component: `const t = useT()` from `#use-t`, for server and client components alike. In a page or action that waits: `const t = await getT()` from `src/lib/language/server.ts`. Then `t("Belum diisi", "Not filled in yet")`. The name of a page: `titled(both("Masuk", "Log in"))`.
- Outside a component, or for something that may still be on screen when the language changes (an error, a label, the answer of an action): `both("...", "...")` gives a `Text`, and whoever shows it calls `t(text)`. Every `RuleError` takes one.
- Write a whole sentence in each language, with its values in it. Do not build one from translated pieces: the order of words differs. `plural(3, "photo")` is for English.
- Functions that make sentences, dates or numbers take `t` as their last argument, and speak Indonesian without it. Pass it on for the interface. Leave it out for the report.
- A WhatsApp message is in the language of whoever gets it: `messages(translate(person.language))`, and `texts(translate(viewer.language))` for what the bot says. So make it per person, also when several get the same news. Nobody has chosen, or the number is unknown: Indonesian.
- Always in Indonesian: the report itself (everything inside `Papers`) and its PDF. The files are listed in `tests/loose-texts.ts`. A single text like that elsewhere is `onlyIndonesian("...")`.
- What people type is never translated. User IDs and addresses do not change.
- Kelompok, desa, daerah, penerobos, KI, Wakil KI, KU, PKU, infaq, notulen and musyawarah stay as they are in English. They are explained in `src/lib/words.ts`. Use the words English already has for the rest: attendance, census, problems, suggestions.
- A line in admin's history is one of the `LINES` in `src/lib/history-lines.ts`. It is stored in Indonesian and translated when shown, so never change the Indonesian of an existing one.
- A starting answer of the FAQ has its English in `src/lib/faq-english.ts`, under a key made from the Indonesian text. A migration that changes such an answer needs a new key and a new English text there; `tests/language.test.ts` says which one is missing.

## Where features go

| Feature | Place |
| --- | --- |
| Report form, KI review | `src/app/reports/[kelompok]/[month]/` and `src/components/report/`. What a person may do right now is `offers()` in `src/lib/report/overview.ts` |
| One-page report and its PDF | `src/app/reports/[kelompok]/[month]/sheet/` |
| Desa board and both desa PDFs | `src/app/desa/` |
| Report over several months | `src/app/reports/[kelompok]/period/` and `src/app/desa/period/`, sums in `src/lib/report/period.ts`, ranges and their names in `src/lib/report/range.ts` |
| Notulen | `src/app/minutes/`, data in `src/lib/data/notulen.ts` |
| Questions and answers (FAQ) | `src/app/faq/` to read, `src/app/admin/faq/` to change, data in `src/lib/data/faq.ts`. The first ones come from a migration; admin's changes are never overwritten |
| Accounts, desa and kelompok, deadlines, unlocking, settings, system lock | `src/app/admin/` |
| Search (Cmd/Ctrl + K) | `src/components/search/`, the address `src/app/api/search/`, what it finds in `src/lib/data/search.ts`. It reads through the same functions as the pages and has no access rules of its own. A new page of the menu also goes into `src/lib/search/pages.ts`: a test says which one is missing |
| Languages | `src/lib/language/`, the button in `src/components/ui/language-button.tsx`, its action in `src/app/language/` |
| Photos | `src/lib/photos/`, `src/lib/data/photos.ts`, `src/components/photos/`. Limits and results in docs/foto.md |
| Server, deploys, backups | `deploy/`, `docker-compose.prod.yml` and `src/start.ts`. Explained in docs/deploy.md, tested by `deploy/test/run.sh`. A new place for files or data must be added to `backup` and `restore` in `deploy/laporan` |
| WhatsApp and reminders | `src/lib/whatsapp/`. `changeReport` queues the notice itself, in the same transaction. Nothing else sends. Which messages admin can turn off is `SWITCHES` in `switches.ts`, shown at `src/app/admin/whatsapp/notifications/`. Which PDF goes out, and whether it may, is `attachment.ts`. Setup in docs/whatsapp.md |

## Shared files

Other people may be changing these at the same time. Keep edits small, add lines instead of reordering, and merge `main` first.

- `src/lib/db/schema.ts` and `drizzle/`: the schema already covers the whole plan. If you do need a migration, merge `main`, then run `pnpm db:generate`. If `main` gained one meanwhile, delete yours and generate it again; never edit a merged migration. A deploy migrates while the old version still runs, and a failed deploy goes back to it, so a migration must also work with the version before it: add, do not rename or drop. Start the Server test workflow by hand for a migration that changes existing data or tightens a column; skip it for one that only adds a table or an optional column (docs/deploy.md).
- `src/lib/permissions.ts`, `src/lib/labels.ts`, `src/lib/routes.ts`, `src/lib/settings.ts`
- `src/components/ui/`, `src/app/globals.css`, `package.json`
- `src/components/home/`: the home page of each role

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
