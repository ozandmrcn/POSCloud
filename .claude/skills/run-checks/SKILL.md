---
name: run-checks
description: Choose and run the right checks for a change in the POS Cloud desktop app. Use before committing, at the end of a phase, or when the owner asks for a test run or an installer.
---

# Run the checks

Run the commands in PowerShell (the owner's machine is Windows).

**Before each commit**, at the same time:

```
npm run typecheck
npm run lint
npm run format:check
```

**At the end of a phase:** `npm run build`.

**Only when the item or the owner asks for it:** `npm run dist` builds the Windows installer into
`release/`. Never commit that folder and never attach a locally built installer to a release by hand:
releases come from the release workflow.

**Only when the owner asks for a test run:** `npm test`. Read the first failure, not the count. Fix
failures in their own commits; never skip or weaken a test.

If a script does not exist yet (before Phase 0 is done), say so in the report instead of skipping it
silently.
