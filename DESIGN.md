# Design

Design A, "Satu per satu": the site asks for one thing at a time and always leads to the next unfinished item. People use it once a month, mostly on a phone. Source: page A of the [Doop canvas](https://doop.design/c/oZ0mMWdckr).

Every page is a dark green ground with a bar and one plain-language title, and a white panel with rounded top corners that holds the content (`AppShell`). The title says where things stand ("Tinggal 3 lagi, lalu kirim"), not what the page is called.

From 1200px the same pages have the layout of a desktop, "Meja kerja". See below.

## Tokens (`src/app/globals.css`)

| Token | Value | Use |
| --- | --- | --- |
| `--deep` | `#194a3a` | Ground, main buttons, finished marks, small headings |
| `--mid` | `#5e9f88` | Progress, waiting marks, focus ring. Not for small text |
| `--ink`, `--muted` | `#17211d`, `#4b5f56` | Text, secondary text |
| `--on-deep` | `#d4e4dc` | Secondary text on green |
| `--line`, `--tint` | `#d4e4dc`, `#e0ece6` | Dividers; bar tracks and chosen chips |
| `--danger`, `--danger-tint` | `#b3261e`, `#fcebe9` | Unfinished, or failed; the asterisk of a required field, `#ff9f94` on green (`--required`) |
| `--todo`, `--todo-tint` | `#1d5a9e`, `#e3effc` | An empty field that must be filled in. Never for a mistake |
| `--warn`, `--warn-tint` | `#7a4a00`, `#ffefcf` | "Coba cek lagi", which never blocks |
| `--radius-small` / `-control` / `-panel` | 12 / 16 / 28px | Small inputs; buttons, fields and cards; panel and sheets |
| `--gutter` | 24px, 56px from 800px wide | Side space |

Red, amber and blue carry meaning only. Say the same thing in words or with an icon too, never by colour alone.

## Type

Atkinson Hyperlegible Next, self-hosted, with tabular figures. Titles are 800 weight at `--text-title`, a question in a form step uses `--text-question`, names and labels are 700, text is 16px or more in inputs so phones do not zoom.

## Components (`src/components/ui`)

`AppShell`, `Button` / `ButtonLink` / `SubmitButton`, `TextField`, `PasswordField`, `TextArea`, `NumberField`, `ItemCard` (unfinished), `SummaryLine` (finished), `ProgressDots`, `Warning`, `Tag`, `Sheet`, `Icon`, `Logo`, `SelectField`, `ChoiceField`, `MonthFields`, `Rows` / `Row`, `IconButton`, `Notice`, `CopyButton`, `ActionForm`, `StatusButton`, `Slide`, `Switch`, `LanguageButton`. See them at `/components`.

- Icons are Lucide through `Icon`, one stroke weight. Each report item has its own in `ITEM_ICON`.
- `Sheet` slides up on a phone and is a centred dialog from 800px, or with `beside` a panel at the right on a desktop. Use it for a short decision, not for a form step.
- The next step is one full-width button at the bottom of the screen.
- Lists that lead somewhere are `Rows`. A finished action answers with `Notice`, next to the button that did it.
- A user ID or password to pass on is selected whole by one tap (`user-select: all`).
- A field with `required` has a red asterisk behind its label and is blue while it is empty; both come with the field. One that may stay empty says "(boleh dikosongkan)" (`optional`). A form starts with "* wajib diisi": `ActionForm` adds it by itself, any other form uses `RequiredNote`.
- `ActionForm` keeps what was typed when something is wrong, and says so above its button.
- A code from a message is one field with wide figures, not six boxes, so a phone can fill it in and pasting works.
- `Switch` is for something that is on or off at once, without a button to save it. It shows its state by the place of the knob, not only by colour. On a green ground the page gives it its colours (`--switch-on`, `--switch-off`, `--switch-inside`). One that does nothing, because something above it is off, is `idle` and can still be changed.
- Something that reaches many people when it goes on, such as the notifications, is not a `Switch` but a button that asks first and says how many.
- Touch targets are at least 44px.
- `LanguageButton` stands at the top right of every page, before the account button. It shows the language in use, as a flag and as ID or EN: a flag alone is not clear to everyone. One tap changes it. The button answers at once and the page follows as a whole, in place and without an entrance: what is typed, open or scrolled stays.
- The bar of a phone holds the place, the month and three buttons, so the month is short there ("Des 2026", `BarMonth`). When it is still too full, the month goes on two lines before the name of the place does.

## Desktop: Meja kerja (`src/app/desk.css`)

A desktop does not get a stretched phone page. From 1200px every signed-in page is a white desk beside a green menu that stays: page "Meja kerja" of the Doop canvas. Below 1200px, on phones and tablets, nothing of it exists. An iPad up to 11 inch keeps the layout of a phone, on its side too.

- There is one set of pages. A page has both layouts in the same markup, and the desktop part is CSS behind `@media screen and (min-width: 1200px)` and `body:has(> [data-menu])`. A page without the menu, such as the login page, and everything printed has none of it. `desk-only` and `phone-only` are for what has another place on each. Do not make a second page.
- `SideMenu` goes around every page from `app/layout.tsx`: where someone can go, the months of the year with how each stands, and the account and language at the bottom. What the menu has, a page does not repeat there.
- `AppShell` puts its parts into one grid: the title at the left of a white head, what can be done at its right, the content below. Desktop only: `list` (at the left), `side` (a panel at the right with the footer below it), `above` (the head of the whole, while one part of it is open), `actions` (buttons in the head) and `listFirst` (a wide list with the open thing beside it).
- A list and what is open from it stand beside each other: the items of a report and the form, the accounts and one account, the board and one kelompok (`Sheet` with `beside`). The KI signs and sends back in such a panel too. On the WhatsApp pages the three states (number, notifications, bot), the test message and the log stand at the left, and the open part beside them. What a notification says opens in the panel.
- The form has its figures on lines, each with last month at the end, and last month's points beside the ones being written. The KI reads the whole report in one table (`ReportTable`).
- A finished report is there as its own sheet (`SheetBeside`). A line of the list beside it is a button that lights its section up for three seconds (`sheet-parts.tsx`), unless it leads to the form. "Lembar laporan" lights up the whole sheet, and has the link to the sheet's own page at its end. What lights up is a layer over the sheet, in green, so nothing on the sheet moves and no PDF has it. The desa report keeps the full size of its sheet, with the parts in a bar above it.
- A page that is one long list stands still (`still` in `AppShell`, with a `StillList`): Akun, Riwayat and Notulen. The menu, the head, the search or filters and the column heads stay, and only the rows scroll. Where rows stand under a day or a month, that heading stays until the next one comes. A panel beside the list scrolls by itself below the name of who is open. Below 520px of height it is an ordinary page that scrolls. The browser does not remember where such a list was, so `StillList` does; another search, order or filter starts from the first row.
- A button is as wide as its words and 44px high. After "Kirim ke KI" the page stays and changes in place; the green page is for phones.
- Check 1200, 1280, 1440 and 1920 in both languages, and that 390, 768 and 1180 did not change.

## A4 pages (`src/components/paper`)

Every report is A4 landscape and laid out like a slide, because the client asked for a page as in PowerPoint: the figures on the left, the points below each other on the right (`Halves`). It is still a PDF, and it is the only format.

`Paper` is one such page: a green band with the title and what it says on the left, the month and our name on the right. Sizes inside are in `em`, because the text of a page is made as large as fits (`FitPage`, from 18px down). It tries these in order, and moves the line between the two halves to where the text can be largest:

1. as drawn, down to 15px;
2. with less white space, down to 14px (`tight`);
3. with the points in two columns, down to 12px (`columns`);
4. as three columns of text, down to 9.5px (`flow`), for the fullest report of a kelompok, which has to stay on one page.

A desa report and a report over several months do not go below 12px. When that is too much, they go on to a next page at 13px (`over`): the figures first, over the whole width, then the points in rows of two. An ordinary report of a kelompok has text of about 15px, which is 11 pt on paper.

Below 972px of window a page becomes one readable column, as on a phone; parts use `@container paper (max-width: 859px)` for that. Up to 1252px the sheet is there, smaller as a whole. Printing always gives the sheet, from a phone too.

`People` opens the report of a kelompok and of the desa, as in the client's own report: the total large, with a bar of dewasa, generus and balita. A kelompok's also names the men and women among the adults (`split`) and puts them beside the total. `KelancaranFigures` follow, a line each with the percentage at its end, the same percentages as the rest of the page. The four bars of absensi stand below each other, so they can be compared.

A report the KI has not approved gets the draft mark across the page and in the header. An approved monthly report of a kelompok has the signature of the KI or Wakil KI at the bottom of the right half, above the name, the role and the date. Desa reports and reports over several months have none, and neither does a report approved before there were signatures.

Photos come four to a page, in one row when they are upright and in two when they are wide. The photos of a row are equally high.

## Search (`src/components/search`)

Cmd or Ctrl + K, "Cari" at the top of the menu, and the magnifier in the bar of a phone or tablet open one box over any page: direction A of page "Pencarian" of the Doop canvas. From 640px it is 640px wide, near the top, over a dimmed page. On a phone it is the whole screen, and the logo in the bar makes room for the magnifier.

- It opens and closes at once, without an animation, because whoever uses the keys does so often. It does not open over another panel, where a signature or a choice may be half done.
- It stays quiet: small heads, one line for a result, green only on the chosen one. A question and a point are sentences, so they have a second line that says where they are from.
- Before typing it says what this person can search, with examples that do find something. Nothing found has its own text, and so has a lost connection.
- It shows five of each kind and counts the rest. What someone typed before stays in view until the new results are there. Enter pressed too soon waits for them.
- With a finger no row is marked and there is no line of keys, but there is a "Tutup" button.

## Desa pages

`DesaTabs` (Papan, Laporan) sits beside the title on a tablet and below it on a phone, in `AppShell`'s `aside`. A desktop has both in its menu.

`DesaBoard` is prototype B's combined sheet: a column for every kelompok, the desa total at the end. A kelompok's column is tinted and holds figures once its KI has approved; until then it says "Terisi" or, in red, "Belum" for every item. Eight kelompok fit at 1200px. The client likes it on a laptop: keep what it shows as it is there. On a desktop the total stands on green, and the name of a kelompok opens its figures and points beside the board (`KelompokPanel`).

Below 1100px, on a phone and an upright tablet, the board is `DesaList`: the kelompok below each other, because swiping sideways hid most of them. Nothing on it scrolls sideways. From top to bottom:

- Who is in, who waits for the KI and who has not sent anything, by name. With the total below it this fits on the first screen of an ordinary phone. It is left out when all kelompok stand the same.
- The desa total on green, above the kelompok and not at the end.
- A line for each kelompok, in the order of the desa, with hadir, infaq and the number of people below each other so they can be compared. A mark on the bars says where the desa stands. A kelompok that is not approved says what is missing in the place of its figures, in the words and dashes of the sheet.
- A line with figures opens in its place to the rest of the sheet, the groups of sensus and the points themselves. One that is not approved does not open: there is nothing more to see.
- The name of a column and "Bandingkan satu angka" open one figure of all kelompok in a `Sheet`, from the highest to the lowest. Any figure of the sheet can be chosen there.

This takes the place of `KelompokBars` below the board, so no figure stands there twice. Below 360px a name stands above its figures. What a figure is called and how it is written is in `board-lines.ts`, for the sheet and the list alike.

The desa report has two forms. `DesaSheet` is the whole desa on one page: people, kelancaran, and the points of all kelompok in one list, each ending in where it is from. `DesaReport` has a page for every item. Its `DesaTable` puts kelompok below each other with the total in green; without room for the columns, each kelompok becomes a block with a label at every figure. "Laporan lainnya" is on all of these only when an approved report has it, or the desa added it. A point the desa added stands after the others, marked "tambahan desa", with a line below that says it is not part of what was approved.

## Filling in a report

- One item per screen, each figure beside its headcount. All of them run in the browser, so they work without a connection.
- Absensi asks for its total and four percentages together, as the client chose from prototype C. Each percentage has a bar with a mark where last month stood. The sum stays in sight in the bar at the top (`pinned`), amber when it is off.
- Every figure is required: an empty one is blue and says "isi", and keeps its size when it is filled in. It turns red only after someone presses "Simpan" without it. A list of points is blue until it has a point or its "Belum ada" tick.
- Warnings, a clash and empty fields appear below the numbers, so nothing moves under someone's fingers. A row says in words that it is empty or was changed elsewhere.
- A phone keyboard can leave less than 200px. The field, its headcount and the sum must fit in that, so below 480px of height the button at the bottom scrolls along. Try it on a phone or an emulator: a small browser window has no keyboard.
- Next to a figure stands last month's, and last year's once there is one: "Februari 76%, turun 28 poin".
- Everything saves by itself. One line above the button says how that is going; red only when something is still on the device.
- "Simpan" leads to the next unfinished item. Going on with empty fields asks first, and "Lewati dulu" lets people pass.
- "Laporan lainnya" is optional. It stands below the six under "Kalau ada", never in red, and the form never leads to it by itself.
- When two people changed the same field, both values are shown and someone chooses.
- A finished report is a list of lines that open in place. Bullets start open, figures closed.
- The KI or Wakil KI signs in the panel behind "Setujui" (`SignaturePad`): a box twice as wide as it is high, with his name below it. A line or a cross counts, a dot does not. Arrow keys draw, Shift and an arrow moves the pen. The box keeps its drawing when the panel closes, the phone turns or the connection drops.
- The month in the green bar opens the month choice (`MonthPicker`): one year of twelve months, each with its state in words.

## Choosing a period

- On a report page the month in the green bar opens `PeriodPicker`: a month, a quarter, a semester, since January, or two months of one's own. Every choice is a link and says how many of its months are approved.
- A report over several months has absensi, infaq, sensus and three lists of points, in that order. Its header says which months are missing, and every remark and point names its month. Absensi and infaq are sums, so they read `240 dari 400`, never `240 orang`, with a line that says so (`sumNote`). On the sheet the graphs and the lists are on the right. "Laporan lainnya" comes last, only when an approved month has it.

## Graphs (`src/components/graph`)

Presensi, infaq and sensus have two graphs. Both are made from what the page already holds, so they follow its access rules, and only approved reports count.

- `TrendGraphs` shows hadir, infaq and the number of people from month to month, a column each with its figure above it. A percentage stands in the room that would be 100%. A month the KI has not approved keeps its place as a dashed box. It needs two approved months. A kelompok's page shows six months, a report over several months all of its own.
- `KelompokBars` puts the kelompok of a desa below each other in a table, with a mark where the desa stands. It is below the board on a laptop, and in the desa report over several months. It needs two kelompok.
- A desa's number of people takes each kelompok's last approved month, as the sensus of a period does: a report that is late must not look like people who left. `3/8` below a month says how many kelompok it covers. The board has no graph over the months, because its own total holds only the reports of that month.
- Every figure is written out, so nothing has to be read from a length or a colour. A screen reader hears month and figure, or a normal table.
- They draw when someone gets to them (`Draw`), and stand still in print. The one-page reports of one month have no graphs: they have to fit on one page.

## Motion

Shared motion is in `src/app/motion.css`, with one attribute per job, so a page asks for it and does not write its own. The app should feel alive, but the form is filled in on a phone every month and must never wait for an animation.

- **Pages** come in from where someone is going: a link forward from the right, back from the left, the same page after a decision from below (`Direction`; `heading()` before a move without a link, `data-nav` on a link). `data-enter="each"` lets the parts follow each other, the whole within 600ms. A form step takes 200ms and comes in at once. The browser's own back and forward do not move, because phones animate those.
- **Hover** has an order: the line or button answers first, its icon 50ms later, the arrow at its end after 100ms (`data-wash`, `data-icon`). Only behind `(hover: hover) and (pointer: fine)`.
- **Press** scales to 0.97 in 140ms.
- **Bars** draw from where they start (`data-grow`), and follow what is typed. A step mark in `ProgressDots` draws only when that item was finished since the person last looked.
- **Work on its way** shows in the button itself (`StatusButton`), or on the link after 200ms (`LinkArrow`, `LinkBusy`). "Terkirim" and its tick are only for what the server has confirmed. A refusal comes in above the button and leaves it ready to press again.
- **Two big moments.** Sending to the KI: the plane leaves, the button says "Terkirim", and opens up to the green page (`GrowPage`). Approving: the button says "Disetujui", and the KI's own signature travels from the box to its place on the report, where the stamp follows (`signature-flight.ts`). Anything else stays small.
- **Blinking** is only for pointing at a section of the sheet: four times in three seconds, never faster than twice a second. With `prefers-reduced-motion` it stays lit instead.
- **Sheets** take 450ms on a phone and 260ms on desktop, and leave sooner. What opens and closes is a transition, so it turns around from where it is. Keyframes are for what comes in once.
- Move `transform`, `translate`, `scale` and `opacity`. `clip-path` is for bars and the green page, height only for a line that opens in place.
- With `prefers-reduced-motion` nothing travels or grows; it only fades. In print nothing moves at all: a PDF must never catch an animation halfway, so entrances belong inside `@media screen`.

## Words

Plain Indonesian, "Anda". A button names what it does ("Kirim ke KI"). An error says what is wrong and what to do next.

English says the same just as plainly, for young people who read it more easily: short sentences, "you", no word that needs a dictionary. Words of the community stay (kelompok, penerobos, KI, infaq). The report itself stays Indonesian, and says so above its pages. A WhatsApp message is in the language of whoever gets it.
