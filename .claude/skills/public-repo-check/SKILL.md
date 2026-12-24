---
name: public-repo-check
description: Check a staged diff of the public POS Cloud repository for anything that must not be published. Use before every commit and before every push or release.
---

# Public repository check

This repository is public. Before committing, read `git diff --cached` once only for these:

1. **Secrets:** tokens, passwords, device secrets, API keys, signing certificates (`.pfx`, `.p12`),
   private keys, `.env` files. Search the staged diff:

   ```
   git diff --cached | Select-String -Pattern 'token|secret|password|BEGIN .*PRIVATE|Bearer '
   ```

   Every hit must be a variable name, a type or a test placeholder, never a real value.

2. **Our infrastructure:** real server hostnames, IP addresses, ports of our servers, SSH, VPN or
   database names. Only `POS_API_URL` placeholders such as `https://api.example.com` may appear.
3. **Real people and businesses:** names, emails, phone numbers, receipts, screenshots or logs with real
   data. Test data uses obvious fakes ("Cafe Test", `owner@example.com`).
4. **Private repositories:** no copied code, plans or docs from the backend or web repositories.

If anything matches, unstage it, fix it and tell the owner. If something secret was already committed,
do not try to hide it with a new commit: stop and tell the owner, because the value must be rotated.
