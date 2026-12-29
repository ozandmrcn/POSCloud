# POS Cloud Plan

Small Windows desktop app that connects a cafe's PC to the POS service and prints kitchen tickets, bill
summaries and payment slips on the PC's printers. Rules are in `AGENTS.md`. Work top to bottom.

It depends on the backend's cloud printing endpoints (backend `PLAN.md` Phase 21). Items that need a
backend item name it as "(backend 21.x)"; until that item is live, develop against a mock of the API in
the tests and do not guess shapes: use the backend Swagger.

How it should feel (owner's words, 2026-12-24): very small and simple, very few things on screen, in the
style of the POS web app; anyone running a cafe can install it from a setup file and use it without
technical knowledge.

Screens (the whole app):
- **Welcome tutorial** (first launch only, skippable): three or four short steps.
- **Sign in**: email, password, "Sign in".
- **Choose business**: the user's businesses as cards.
- **Home**: a status card ("Connected: Cafe Mavi" / "No connection"), the stations this PC prints, each
  with its printer and a small test button, and "Add station".
- **Station**: name, printer, paper width, "which products print here", "This PC prints this station".
- **Settings**: "Send orders to the kitchen automatically" (off by default), "Start with Windows" (on),
  language, "Change business", version and "Check for updates".

## Phase 0: Foundation

- [x] 0.1 Scaffold with electron-vite: React and TypeScript strict in main, preload and renderer;
  `src/shared` for the IPC contract. Scripts: `dev`, `typecheck`, `lint`, `format`, `format:check`,
  `test`, `build`, `dist`.
- [x] 0.2 Security defaults from `AGENTS.md`: context isolation, sandbox, CSP, single instance, external
  links only over `https:`. A typed preload API with argument validation and its unit tests.
- [x] 0.3 Design system: Tailwind CSS 4 with the POS web colors, radius and fonts (bundled, no network
  fonts), light and dark themes from the system, a few base components (button, card, switch, select,
  status pill). Window about 420 x 640, not a full-screen app.
- [x] 0.4 Languages: Turkish and English, following the system language, switchable in Settings. All text
  in two message files; a test checks both have the same keys. Turkish characters render correctly.
- [x] 0.5 Configuration: `POS_API_URL` from the build environment, `.env.example` with a placeholder,
  extend the existing `.gitignore` if the scaffold adds new output folders.
- [x] 0.6 CI (`.github/workflows/ci.yml`) on `windows-latest`: install, typecheck, lint, format check,
  unit tests, build. No secrets needed.
- [x] 0.7 `README.md` for people who will use the app (what it does, download, first steps) and a short
  section for developers. Nothing about our servers.

## Phase 1: Sign in and choose the business

- [x] 1.1 Sign-in screen: email and password, one button, generic error text ("Email or password is
  wrong"), clear message for no internet and for too many attempts. The password goes only to the main
  process and is never stored.
- [x] 1.2 Business picker: list the user's businesses (name only). Anyone the owner allowed to connect
  printers (the owner always, staff with the printer permission) can pick a business. A business where the
  user lacks that permission is shown greyed out with "Ask the business owner for printer permission".
- [x] 1.3 Pairing (backend 21.2): pair the PC with the chosen business, name it after the Windows computer
  name (editable later), store the device id and secret with `safeStorage`, then discard the user tokens.
- [x] 1.4 Stay connected: exchange the device secret for a device token when needed and before it
  expires; on `DEVICE_REVOKED` show "This PC was removed from the business" and go back to sign in.
- [x] 1.5 Change business: confirm, revoke the device (backend 21.2), clear local data, back to sign in.
- [x] 1.6 Tests: IPC validation, token refresh timing, revoked device, secret never written in plain text.

## Phase 2: Connection and printers

- [x] 2.1 Realtime socket with the device token (backend 21.3): reconnect with growing delay, refresh the
  token on an auth error, read pending jobs after every connect.
- [x] 2.2 Status model: Connected / Connecting / No internet / Server unreachable / Printer not found.
  One source of truth used by the Home card, the tray icon and its tooltip.
  Implemented in `src/shared/connection-status.ts`, `src/main/connection-status.ts`,
  `src/renderer/src/components/StatusPill.tsx`, `src/renderer/src/screens/Home.tsx`,
  `src/main/tray.ts`. Tests in `src/shared/connection-status.spec.ts` and
  `src/main/connection-status.spec.ts`.
- [x] 2.3 Local printers: list them with Electron's printer API, report them to the server on start and
  when they change (backend 21.2), and notice a printer that disappears.
- [x] 2.4 Tray: icon with the status color, menu with "Open", "Print test page", "Quit". Closing the
  window keeps the app running in the tray.
- [x] 2.5 Tests: status transitions, reconnect delays, printer list changes.

## Phase 3: Stations

Owner decision (2026-12-26, left to the agent): the app only reads the stations and maps them to its
printers. Adding and renaming stations (3.3) and choosing products (3.4) stay in the web Printers section,
so a printer PC gets no more rights than it needs. Needs a server that lets a paired PC read
`GET /v1/printers/status`.

- [x] 3.1 Home lists the business's stations (backend 21.1) and shows which ones this PC prints, each with
  its printer and status.
- [x] 3.2 Station screen: "This PC prints this station" switch, printer select, paper width (58 / 80 mm),
  copies (backend 21.4). If another PC prints this station, say so and ask before moving it here.
- [ ] 3.3 Add, rename and remove stations from the app (backend 21.1). A station named "Kasa" can be marked
  as the receipt station.
- [ ] 3.4 "Which products print here": categories with a checkbox each, a category can be opened to pick
  single products (backend 21.1, `PUT /v1/stations/{id}/products`). Search box for long menus.
- [x] 3.5 Test print per station (backend 21.6).
- [x] 3.6 Tests: station list rendering, moving a station from another PC, product picker selection.

## Phase 4: Printing and the queue

- [x] 4.1 Job intake (backend 21.5): jobs from the socket and from the pull are merged by id; a job already
  queued or printed is ignored.
- [x] 4.2 One queue per printer: jobs print one after another, oldest first. Many jobs at once (a busy
  Friday night) never block the UI and never get lost when the app restarts: the queue is saved on disk.
- [x] 4.3 Templates: kitchen ticket (large item names, quantity, notes, table, waiter, time, "LATE" line
  for late jobs), bill summary and payment slip (lines, discounts, VAT breakdown, totals, footer, the
  no-fiscal-value wording exactly as sent), test page. 58 and 80 mm layouts. Rendered as HTML in a hidden
  window and printed silently to the chosen printer.
  Note: the job payload has no VAT fields yet, so no VAT breakdown is printed.
- [x] 4.4 Results: report `PRINTED` or `FAILED` with a short code (`PRINTER_NOT_FOUND`, `PRINTER_ERROR`,
  `RENDER_ERROR`); retry a failed print twice with a short delay first. Keep the ids of the last 500
  printed jobs on disk so a lost result never prints twice.
- [x] 4.5 A small "Recent prints" list on Home (last 10, time, station, status, no contents).
- [x] 4.6 Tests: ordering, dedupe after restart, retry policy, 50 jobs at once, both paper widths,
  Turkish characters in templates.

## Phase 5: Settings and auto-send

- [x] 5.1 "Send orders to the kitchen automatically" switch (backend 21.7), off by default, with one line
  that explains it: "New orders print in the kitchen without pressing Send".
- [x] 5.2 "Start with Windows" (on by default after installing): starts hidden in the tray.
- [x] 5.3 Language, PC name, version, "Check for updates", "Change business".
- [x] 5.4 Tests: settings persistence, auto-start toggle calls, auto-send switch error handling.

## Phase 6: First-run tutorial

- [x] 6.1 Three or four steps with a picture each: "Sign in with the owner account", "Pick your business",
  "Choose what this PC prints", "That is it: keep the app running, it waits in the tray". "Skip" on every
  step, "Show the tutorial again" in Settings.
- [x] 6.2 Tests: shown once, skip, reopen from Settings.

## Phase 7: Installer, auto-start and updates

- [x] 7.1 electron-builder NSIS installer: per-user install without admin rights, Start menu and desktop
  shortcut, Turkish and English installer text, app icon, uninstaller that removes the auto-start entry.
- [x] 7.2 Auto-start registered on first run (`app.setLoginItemSettings`), launched hidden.
- [x] 7.3 Updates with electron-updater from this repo's GitHub Releases: check on start and every 6
  hours, download in the background, install on the next quit or after "Restart to update".
- [ ] 7.4 (human, postponed) Code signing certificate. Owner decision (2026-12-24): release unsigned for now.
  Without it Windows SmartScreen warns on first install; the
  README explains "More info, Run anyway" until the owner buys one. Signing secrets live only in GitHub
  Secrets. Options checked on 2026-12-24: a Certum "Open Source Code Signing" certificate (cheapest, needs
  an open-source license on this repo and shows the owner's personal name), a regular OV certificate
  (paid yearly, a hardware key or cloud signing is mandatory), or a free signing program for open-source
  projects (SignPath Foundation, if the project qualifies). Microsoft's own signing service does not
  accept individuals outside the USA and Canada. No option removes the warning on day one: it fades as
  downloads build reputation.
- [x] 7.5 Release workflow (`.github/workflows/release.yml`): on a `v*` tag on `main`, build the
  installer on `windows-latest` with `POS_API_URL` from a repository secret (so it is not printed in the
  public build logs) and publish it to GitHub Releases. The web Printers app links to the latest release.
- [ ] 7.6 (human) A public HTTPS address of our own for the API (for example a domain behind the current
  tunnel) before the first public release, so installers do not carry a personal machine name. The
  backend's `CORS_ORIGINS` needs no change for this app.

## Phase 8: Release

- [ ] 8.1 (human) Real-printer check: a USB thermal printer and a network printer, 58 and 80 mm, ten
  orders sent at once from two phones, the PC restarted with jobs waiting, internet unplugged and back.
- [ ] 8.2 First public release `v1.0.0`; the owner checks the installer on a clean Windows 10 and 11 PC.

## Phase 9: Updates the owner controls

- [x] 9.1 "Check for updates" in Settings shows the new version, downloads it with a progress bar and
  installs with "Restart and update".
- [x] 9.2 "Update automatically" setting, off by default. While off nothing downloads by itself; the app
  only says that a new version exists. (Changes 7.3, where downloading is automatic.)
  - Tests: both settings, no network, download failure.

## Phase 10: Table codes and new print layouts

- [x] 10.1 Print a sheet of table codes (QR images) sent by the service.
- [x] 10.2 New layout for kitchen tickets, bill summaries and payment slips at 58 and 80 mm: aligned
  item, quantity and amount columns, clear total, notes easy to read. The owner approves samples first.

## Phase 11: The area name and several stations on one ticket

Owner request (2026-12-29): a cafe with several areas (main hall, terrace, garden) sees which one a table is in.

- [x] 11.1 Kitchen tickets, bill summaries and payment slips print the area name with the table name, when the job
  carries one (an optional field; wait until the service's Swagger shows it).
  - Kitchen ticket: a line of its own above the table name, which stays the largest text. Bill summary and payment
    slip: beside the table name, wrapping when it is long.
  - Without an area the layout does not change; no empty line. The app never looks the name up itself.
  - Tests: with and without an area, no table, long names, Turkish characters, escaping, 58 and 80 mm.
- [x] 11.2 A kitchen ticket may carry several stations (kitchen and bar on one printer): one paper, with the station
  name as a heading above its products. Wait until the service's Swagger shows the field. A ticket with one station
  looks as it does today. The business chooses this in the web app; there is no setting here.
  - Tests: one and several stations, notes, late and reprint marks, long lists, 58 and 80 mm.

Checked on the same day: the app does not split an order, it prints one page per job. One order arriving as several
jobs is solved on the service side.

## Phase 12: One template, decided outside this app

Owner decision (2026-12-29): the business chooses the look of every print in the web or mobile app, the service draws
the page, and this app prints it as it is. The app has no design of its own any more.

- [x] 12.1 When a job carries a finished page (proposed: `payload.document = { html, widthMm }`), print exactly that
  page at that width. Wait until the service's Swagger shows the field, and use its names.
  - Kitchen tickets, bill summaries, payment slips and the test page. The app adds, translates and hides nothing; the
    "late" and "reprint" marks and the non-fiscal wording are already in the page.
  - The page is foreign content: no scripts, no external files, no navigation, no access to the app.
  - A job without a page still uses `templates.ts`, so the app works before and after the service is updated.
  - Tests: with and without a page, a script or an external address in it does nothing, 58 and 80 mm, Turkish
    characters.
- [ ] 12.2 One release later, when every job carries a page: remove `templates.ts` and its texts.
  - A job without a page is then reported as failed, never printed empty.

If the service offers the page before Phase 11 is started, 11.1 and 11.2 need no work here: the page already holds the
area and the station headings.

Done that way: the service's finished page carries both, so 11.1 and 11.2 added no code here.

## Phase 13: TV menu screens

Owner request (2026-12-29): a cafe shows its menu on one or several TVs connected to this computer. The web app draws the
menu; this app only opens it on the right monitors, so nobody has to open a browser or press full screen after a
restart. Optional: the menu also works in a normal browser.

This widens the scope: until now the app only prints. Printing stays the first job, and nothing here may delay it or stop it.

- [x] 13.1 Update "Scope" in `AGENTS.md`: opening the TV menu page on chosen monitors is in scope, drawing a menu is not.
- [ ] 13.2 "TV screens" in the app: a list of the connected monitors with "Show numbers", which puts a large number on each.
  For each monitor: off, or show the TV menu. Off everywhere by default.
  - The page of the web app is opened there, full screen, without a frame. Number, PIN and the choice of the screen are
    typed on that page once; this app neither sees nor stores them.
  - The address of the web app comes from the build environment, like the API address, and is never committed.
- [ ] 13.3 The screens open when the app starts with Windows, also while the app itself stays hidden in the tray.
  - A monitor is recognised after a restart. If it is missing, its screen waits and opens when it is back; it never
    covers the monitor the cashier works on.
  - A page that crashes or does not load is opened again, with growing pauses. The monitors do not sleep while a screen
    is shown, and the mouse pointer is hidden there.
- [x] 13.4 The page is foreign content: an own storage apart from this app, no access to the app, no other address, no new
  windows, no downloads, no permissions except keeping the screen awake.
- [ ] 13.5 Leaving: Escape on the screen, or "Close" in the tray menu. Closing the screens never stops printing.
  - Tests: none, one and three monitors, a monitor unplugged and back, changed order, crash, no internet at start, another
    address is refused, printing while the screens run.
- [ ] 13.6 (human) One day on a computer with two TVs and a printer; look at the memory. The 150 MB of the idle app do not
  include open screens; write the measured number in the README.

Wait with 13.2 until the web app has the page.
