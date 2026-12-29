# POS Cloud

A small Windows app for cafes. It connects a PC to your business on the POS service and prints kitchen
tickets, bill summaries and payment slips on the printers of that PC. Whoever asks for a print, it
comes out on the PC that serves that station (kitchen, bar, cash desk).

The app is in Turkish and English. It does not print fiscal receipts and does not replace a cash
register.

> **Status:** in development. There is nothing to download yet; the steps below describe the first
> release.

## What you need

- A Windows 10 or 11 PC that stays on while the cafe is open
- A printer that already works with that PC
- An internet connection
- Your account on the POS service

Nothing else: no VPN, no router settings, no extra programs.

## Download and install

1. Open the [latest release](https://github.com/ozandmrcn/POSCloud/releases/latest) and download the
   setup file (`.exe`).
2. Run it. The installer is not signed yet, so Windows may show "Windows protected your PC". Choose
   **More info**, then **Run anyway**. Do this only for a file you downloaded from this page.

## First steps

1. Sign in with the owner account, or a staff account that is allowed to connect printers.
2. Pick your business.
3. Choose which stations this PC prints, and a printer for each.
4. Print a test page. Then keep the app running: it waits next to the clock and prints what arrives.

## TV menu

Connect a TV or a second monitor to the PC, open **Settings** and switch it on under **TV screens**. The
monitor shows your TV menu; type the number and PIN there once. It opens again when the PC starts.
Press **Esc** on that screen to close it.

## For developers

Electron, TypeScript, React and Tailwind CSS. Node.js 22.13 or newer.

```powershell
npm install
Copy-Item .env.example .env   # then set POS_API_URL
npm run dev
```

| Command             | What it does                                  |
| ------------------- | --------------------------------------------- |
| `npm run typecheck` | Type check main, preload and renderer         |
| `npm run lint`      | ESLint                                        |
| `npm run format`    | Format with Prettier (`format:check` to test) |
| `npm test`          | Unit tests (Vitest)                           |
| `npm run build`     | Build into `out/`                             |
| `npm run dist`      | Build the Windows installer into `release/`   |

`POS_API_URL` is read at build time and must use `https:`. `http://localhost` and `http://127.0.0.1`
work only with `npm run dev`. `POS_WEB_URL` (optional, same rules) is the web app's address; without it there
are no TV screens. All network calls happen in the main process; the window talks to it
through the small API in `src/preload`.

The rules for this repository are in [AGENTS.md](AGENTS.md) and the plan is in [PLAN.md](PLAN.md).
