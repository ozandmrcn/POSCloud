# AGENTS.md

## Project

POS Cloud is a very small Windows desktop app (Electron) for cafes. It has one job: connect a PC to a
business on the POS service, pair the PC's printers with the business's stations (kitchen, bar, cash
desk) and print what the service sends. Whoever asks for a print (a waiter sends an order to the kitchen,
a cashier prints a bill summary), it prints on the PC that serves that station.

The people who use it run a cafe, not an IT department. Every screen must make sense to a waiter or an
owner without technical words: "Printer connected", not "WebSocket open".

The backend and the web client are separate, private repositories. This app talks to them only through
the public REST API and the realtime socket described in the backend's Swagger.

## This repository is public

Anyone can read every file and every commit, forever. So:

- Never commit secrets: tokens, passwords, signing certificates, `.env` files, API keys, test accounts.
- Never commit our server hostnames, IP addresses, SSH details, VPN names, database names or
  internal links. The API address comes from the build environment (see "Configuration").
- Never commit customer data, business names, receipts, screenshots with real data, or logs.
- Never copy code, docs or plans from the private backend or web repositories. Describe only what the
  public API contract shows.
- Assume an attacker reads the code: security must not depend on the code being secret.
- Before each commit, read `git diff --cached` once only for the points above.

## Before every task

1. Check the branch: work happens on `developing` (see "Git workflow").
2. Find the item in `PLAN.md`: the one the owner names, otherwise the first unchecked item that is not
   marked `(human)` or postponed. Read only that item and its phase intro.
3. Read the existing code around it. Do not assume files or APIs exist. For a backend endpoint, check the
   backend's current Swagger (the owner provides it or its URL); if it is missing, stop and ask.
4. State a short plan (files to change, tests to add), then implement.
5. If the item is marked **(decision)**, do not code until the owner has answered. When the item already
   lists the answers, those are the owner's answers.

## Rules you must never break

- Do ONE `PLAN.md` item per task, then stop and report. When the owner asks for a whole phase, do its
  items in order, one commit per item.
- Never delete, skip or weaken a test to make it pass.
- Never print the same job twice on purpose: a job id that was printed is never printed again unless the
  user asks for a reprint (which the server turns into a new job).
- Never store the owner's password or user tokens. After pairing, only the device credential is kept,
  encrypted with Electron `safeStorage`.
- Never log tokens, the device secret, passwords or receipt contents.
- Never print a fiscal receipt or present a document as fiscal. The app prints only the non-fiscal
  documents the server sends, with their "no fiscal value" wording unchanged.
- Ask before adding a dependency not listed in "Stack".
- If a requirement is unclear, ask one concrete question. Do not guess.
- Write tests, but do not run them (see "Tests: write, do not run").
- Leave no finished work uncommitted.

## Git workflow

- Develop on `developing`. `main` changes only through a pull request that the owner merges; a release
  tag on `main` builds the installer.
- Push or open a pull request only when the owner asks.
- All code, identifiers, comments, tests, docs and commit messages are in English. The UI is Turkish and
  English.
- Conventional Commits: `feat:`, `fix:`, `chore:`, `docs:`, `test:`, `refactor:`, `ci:`, `build:`.
- Stage files explicitly and review `git diff --cached` before committing.
- Files use LF line endings.

## Scope

- In scope: sign in, choose a business, pair the PC, pick stations and products, map stations to local
  printers, receive and queue print jobs, print them, report the result, a test print, the auto-send
  switch, start with Windows, a first-run tutorial, an installer and automatic updates, and opening the web
  app's TV menu page on chosen monitors (the app never draws a menu; printing comes first).
- Out of scope: taking orders, bills, payments, reports, drawing or editing menus, fiscal
  cash registers, printer drivers, macOS and Linux (later, if the owner asks).
- The server decides what prints where. The app never builds a document from its own data; it renders the
  job payload it receives.

## Stack

Electron, TypeScript (strict), npm, electron-vite (Vite for main, preload and renderer), React, Tailwind
CSS 4, lucide-react icons, socket.io-client, qrcode-generator (table codes), electron-builder (NSIS installer), electron-updater (GitHub
Releases of this repo), Vitest, ESLint, Prettier. Use the current stable versions when Phase 0 starts and
read their current docs; do not write Electron or electron-builder APIs from memory.

Keep it small: the installed app should stay well under 150 MB of RAM when idle in the tray.

## Structure

    src/main       Electron main process: windows, tray, auto-start, updates, API and socket client,
                   job queue, printing, secure storage. All network calls happen here.
    src/preload    The only bridge to the renderer: a small typed API via contextBridge.
    src/renderer   React UI: sign in, business, stations, settings, tutorial. No Node access.
    src/shared     Types shared by main and renderer (IPC contract, job and station types).
    resources      Icons and installer assets.
    tests          Unit tests next to code (`*.spec.ts`); `tests/` for flow tests.

## Security defaults (Electron)

- `contextIsolation: true`, `sandbox: true`, `nodeIntegration: false`, a strict Content-Security-Policy,
  no `remote` module, no `webview`.
- The renderer never calls the API. It asks the main process through the preload API, which validates
  every argument.
- Open external links only with `shell.openExternal` and only for `https:` URLs.
- One instance only (`app.requestSingleInstanceLock`). A second launch focuses the first window.
- Auto-update only from this repo's GitHub Releases over HTTPS (signed once the owner has a code
  signing certificate, see `PLAN.md` 7.4).

## Configuration

- `POS_API_URL` is set at build time (GitHub Actions variable for releases, `.env` for development,
  `.env.example` documents it with a placeholder). It is never committed with a real value.
- The user never types a server address.
- The cafe installs only POS Cloud: never require a VPN, a network change, an open port, a driver of
  ours or any other program. The API must be reachable over the public internet.
- `POS_API_URL` must be `https:` (the device secret travels over it). Only `http://localhost` and
  `http://127.0.0.1` are accepted, and only in development builds; any other `http:` value stops the build.
- CORS does not apply: the main process sends no browser `Origin`, so the backend's web origin list never
  needs an entry for this app. This is one more reason the renderer never calls the API itself.
- The release address should be our own domain, not a personal machine or VPN name, because every
  installer contains it and anyone can read it.

## How it connects (contract summary, check the backend Swagger)

1. Sign in with email and password (the backend login route), then list the user's businesses.
2. The user picks a business; the app pairs the PC and receives a device id and a device secret once.
   The user tokens are then discarded.
3. The app exchanges the device secret for a short device token whenever it needs one, so the PC stays
   connected until the user changes the business ("Change business" revokes the device and starts again).
4. With the device token it opens the realtime socket, reports its printers, reads its jobs on every
   connect and every 60 s, and receives new jobs as they come.
5. Each printer has its own local queue: jobs print one after another in the order received. After
   printing, the app reports `PRINTED` or `FAILED` with a short error code. A job id already printed is
   skipped (the ids of the last 500 printed jobs are kept on disk), so a lost result never causes a
   second print.

## Design

- Look like the POS web app: warm off-white background `#faf7f2`, text `#1f1a17`, primary orange
  `#c2410c`, soft beige `#f5e6d3`, borders `#e7ddcf`, radius `0.75rem`, Inter for text and Fraunces for
  headings. Follow the system light or dark theme.
- One small window (about 420 x 640), two screens at most: Home (connection, stations) and Settings.
  Large touch targets, short sentences, one primary action per screen.
- Status always uses words plus color plus icon: green "Connected", amber "Connecting", red "No
  connection" or "Printer not found".
- The tray icon shows the same status. Closing the window hides it to the tray; "Quit" is in the tray
  menu.

## Tests: write, do not run

The owner runs tests later, in a separate session. Write unit tests for the queue, the dedupe, the
status model, the IPC validation and the templates in the same commit as the code. Do not run them.
`npm run typecheck` must still pass, so a test that does not compile is a bug. In the report, list the
test files as written and not run.

## Which checks to run when

1. While coding: `npm run typecheck`.
2. Before each commit: `npm run typecheck`, `npm run lint`, `npm run format:check`.
3. At the end of a phase: `npm run build`. Building the installer (`npm run dist`) only when the item
   asks for it.

These scripts are created in Phase 0; until then, report that they do not exist yet.

## Working on the owner's machine

- Windows. Run `npm`, `npx` and `git push` in PowerShell.
- The owner writes in Turkish and wants short, plain answers in Turkish. Code, commits and docs stay in
  English.

## Definition of done

1. Typecheck, lint, format check (and build at the end of a phase) pass.
2. New behavior has tests, written but not run.
3. The item is checked off in `PLAN.md`.
4. One Conventional Commit per item; nothing secret in the diff.
5. Report: what changed, how to try it, what is left or unverified.
