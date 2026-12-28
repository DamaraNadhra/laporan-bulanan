# Design

Design A, "Satu per satu": the site asks for one thing at a time and always leads to the next unfinished item. People use it once a month, mostly on a phone. Source: page A of the [Doop canvas](https://doop.design/c/oZ0mMWdckr).

Every page is a dark green ground with a bar and one plain-language title, and a white panel with rounded top corners that holds the content (`AppShell`). The title says where things stand ("Tinggal 3 lagi, lalu kirim"), not what the page is called.

## Tokens (`src/app/globals.css`)

| Token | Value | Use |
| --- | --- | --- |
| `--deep` | `#194a3a` | Ground, main buttons, finished marks, small headings |
| `--mid` | `#5e9f88` | Progress, waiting marks, focus ring. Not for small text |
| `--ink`, `--muted` | `#17211d`, `#4b5f56` | Text, secondary text |
| `--on-deep` | `#d4e4dc` | Secondary text on green |
| `--line`, `--tint` | `#d4e4dc`, `#e0ece6` | Dividers; bar tracks and chosen chips |
| `--danger`, `--danger-tint` | `#b3261e`, `#fcebe9` | Unfinished, or failed |
| `--warn`, `--warn-tint` | `#7a4a00`, `#ffefcf` | "Coba cek lagi", which never blocks |
| `--radius-small` / `-control` / `-panel` | 12 / 16 / 28px | Small inputs; buttons, fields and cards; panel and sheets |
| `--gutter` | 24px, 56px from 800px wide | Side space |

Red and amber carry meaning only. Say the same thing in words or with an icon too, never by colour alone.

## Type

Atkinson Hyperlegible Next, self-hosted, with tabular figures. Titles are 800 weight at `--text-title`, a question in a form step uses `--text-question`, names and labels are 700, text is 16px or more in inputs so phones do not zoom.

## Components (`src/components/ui`)

`AppShell`, `Button` / `ButtonLink` / `SubmitButton`, `TextField`, `PasswordField`, `TextArea`, `NumberField`, `ItemCard` (unfinished), `SummaryLine` (finished), `ProgressDots`, `Warning`, `Tag`, `Sheet`, `Icon`, `Logo`, `SelectField`, `ChoiceField`, `MonthFields`, `Rows` / `Row`, `IconButton`, `Notice`, `CopyButton`, `ActionForm`. See them at `/komponen`.

- Icons are Lucide through `Icon`, one stroke weight. Each report item has its own in `ITEM_ICON`.
- `Sheet` slides up on a phone and is a centred dialog from 800px. Use it for a short decision, not for a form step.
- The next step is one full-width button at the bottom of the screen.
- Lists that lead somewhere are `Rows`. A finished action answers with `Notice`, next to the button that did it.
- `ActionForm` keeps what was typed when something is wrong, and says so above its button.
- Touch targets are at least 44px.

## A4 pages (`src/components/paper`)

`Paper` is one A4 page with a green header, used by the one-page report and the desa report. Sizes inside are in `em`, because a full page shrinks all its text together until it fits (15px down to 10px). On a phone a page becomes one readable column; parts use `@container paper` for that. `People` opens the one-page report of a kelompok and of the desa, as in the client's own report: the total large, with a bar of dewasa, generus and balita. A kelompok's also names the men and women among the adults (`split`). `KelancaranFigures` follow, with the same percentages as the rest of the page and their headcounts. When the smallest text is still too much, the page also gives up white space (`data-tight`). A report the KI has not approved gets the draft mark across the page and in the header. An approved monthly report of a kelompok ends with his signature above his name and the date; on a full page the name and date share a line. Desa reports and reports over several months have none, and neither does a report approved before there were signatures.

## Desa pages

`DesaTabs` (Papan, Laporan) sits beside the title on a desktop and below it on a phone, in `AppShell`'s `aside`.

`DesaBoard` is prototype B's combined sheet: a column for every kelompok, the desa total at the end. A kelompok's column is tinted and holds figures once its KI has approved; until then it says "Terisi" or, in red, "Belum" for every item. Eight kelompok fit at 1280px. On anything narrower the sheet scrolls sideways, and the names of the rows stay.

The desa report has two forms. `DesaSheet` is the whole desa on one page: people, kelancaran, and the points of all kelompok in one list, each ending in where it is from. Its text stops shrinking at 12px and then goes on to a next page. `DesaReport` has a page for every item. Its `DesaTable` puts kelompok below each other with the total in green; without room for the columns, each kelompok becomes a block with a label at every figure. "Laporan lainnya" is on all of these only when an approved report has it.

## Filling in a report

- One item per screen, each figure beside its headcount. All of them run in the browser, so they work without a connection.
- Absensi asks for its total and four percentages together, as the client chose from prototype C. Each percentage has a bar with a mark where last month stood. The sum stays in sight in the bar at the top (`pinned`), amber when it is off.
- Warnings, a clash and empty fields appear below the numbers, so nothing moves under someone's fingers. A row says in words that it is empty or was changed elsewhere.
- A phone keyboard can leave less than 200px. The field, its headcount and the sum must fit in that, so below 480px of height the button at the bottom scrolls along. Try it on a phone or an emulator: a small browser window has no keyboard.
- Next to a figure stands last month's, and last year's once there is one: "Februari 76%, turun 28 poin".
- Everything saves by itself. One line above the button says how that is going; red only when something is still on the device.
- "Simpan" leads to the next unfinished item. Going on with empty fields asks first, and "Lewati dulu" lets people pass.
- "Laporan lainnya" is optional. It stands below the six under "Kalau ada", never in red, and the form never leads to it by itself.
- When two people changed the same field, both values are shown and someone chooses.
- A finished report is a list of lines that open in place. Bullets start open, figures closed.
- The KI signs in the panel behind "Setujui" (`SignaturePad`): a box twice as wide as it is high, with his name below it. A line or a cross counts, a dot does not. Arrow keys draw, Shift and an arrow moves the pen. The box keeps its drawing when the panel closes, the phone turns or the connection drops.
- The month in the green bar opens the month choice (`MonthPicker`): one year of twelve months, each with its state in words.

## Choosing a period

- On a report page the month in the green bar opens `PeriodPicker`: a month, a quarter, a semester, since January, or two months of one's own. Every choice is a link and says how many of its months are approved.
- A report over several months has absensi, infaq, sensus and three lists of points, in that order. Its header says which months are missing, and every remark and point names its month. Absensi and infaq are sums, so they read `240 dari 400`, never `240 orang`, with a line that says so (`sumNote`). When the text does not fit on one page, the three lists go below each other in two columns. "Laporan lainnya" comes last, only when an approved month has it.

## Motion

Press feedback scales to 0.97 in 140ms. The sheet takes 450ms on a phone and 200ms on desktop. Nothing else moves. Hover styles sit behind `(hover: hover) and (pointer: fine)`, and `prefers-reduced-motion` is respected.

## Words

Plain Indonesian, "Anda". A button names what it does ("Kirim ke KI"). An error says what is wrong and what to do next.
