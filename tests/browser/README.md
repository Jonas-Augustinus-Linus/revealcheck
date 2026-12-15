# Browser checks

Use Node 22+ from the repository root. Run `npm ci` and `npm run build` if the built site is missing or out of date. Install Playwright in a temporary directory.

```sh
tools=$(mktemp -d)
npm install --prefix "$tools" --no-save playwright@1.58.2
"$tools/node_modules/.bin/playwright" install chromium
NODE_PATH="$tools/node_modules" node --test tests/browser/flows.cjs tests/browser/languages.cjs tests/browser/practice.cjs tests/browser/networks.cjs tests/browser/partners.cjs tests/browser/seal.cjs
```

With Chrome already installed, skip the Chromium installation and add `BROWSER_CHANNEL=chrome` before `NODE_PATH`.

Each run serves `docs/` on an ephemeral loopback port and uses a fresh browser profile. Both English desktop and Korean mobile tests switch scenarios, replay blocks 25, 27 and 85 against the checked-in files, verify a downloaded backup and check the transfer to Onyx lookup. They also exercise corrupt, invalid and mismatched files.

The language tests check the English default on a Korean browser, five languages on narrow screens, preserved files and hash, private URLs and replay. The offline check opens the standalone HTML file with Chromium offline and forbids all other file requests. A data-saving test checks that the first screen requests only HTML and JavaScript and that selecting Spanish fetches only its dictionary.

The practice test verifies that importing personal backups clears example references and preserves deliberately pasted hashes. The network test exercises the activation gate, late responses, local generation and cross-network comparisons. Playwright blocks external HTTP requests and supplies simulated responses to the expected RPC reads. No wallet, live chain or running app server is needed.

The partner tests exercise the on-demand module, the Chapter and Hushbid public query payloads, conflicting replies, 60-second expiry and manual fallback. The Verify workflow runs this suite against the committed pages in Chrome. No real wallet or network vote is used.
