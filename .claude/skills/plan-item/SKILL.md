---
name: plan-item
description: Do one PLAN.md item of the POS Cloud desktop app from start to commit, or a whole phase item by item. Use when the owner says "do 3.2", "start phase 4", "next item" or similar.
---

# Do a PLAN.md item

The rules are in `AGENTS.md`; this is the order that wastes the least time.

1. **Branch.** `git branch --show-current` must say `developing`. Uncommitted `PLAN.md` edits are the
   owner's new items: commit them alone (`docs: plan ...`) first.
2. **Find the item.** Read only the phase intro and the item. An item marked `(human)` is the owner's.
3. **Backend dependency.** If the item names "(backend 21.x)", read that endpoint in the backend Swagger.
   If it is not there, mock it in tests from the Swagger shape the owner gave, or stop and ask. Never
   invent fields.
4. **Find the closest code** and copy its shape: IPC handler in `src/main`, its validated entry in
   `src/preload`, the screen in `src/renderer`, shared types in `src/shared`.
5. **Plan in a few lines**: files to change, tests to add. Then implement.
6. **Check while coding**: `npm run typecheck`. Write the tests, do not run them.
7. **Before the commit**: `npm run typecheck`, `npm run lint`, `npm run format:check`, then the
   `public-repo-check` skill on the staged diff.
8. **Commit**: check the item off in `PLAN.md`, stage files by name, read `git diff --cached`, one
   Conventional Commit per item.
9. **Phase run**: go straight to the next item. At the end run `npm run build` once.
10. **Report** briefly, in Turkish: what changed, which checks ran, which tests were written (not run).
    Push only when the owner asks.
