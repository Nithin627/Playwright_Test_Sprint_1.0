# Playwright TypeScript framework

## Record a browser journey

Run:

```sh
npm run record
```

The recorder opens the automation-practice site in Chrome. Use the page normally; it captures clicks, text entry, select changes, checkbox/radio changes, Enter presses, and scrolling. It prints the suggested Playwright locator as each action is captured. Close the browser window to save a runnable test to a timestamped file under `out/recordings/`.

The locator generator prefers test IDs, labels, placeholders, and accessible roles/names, then falls back to a CSS selector. Password values are replaced with `REPLACE_WITH_TEST_PASSWORD`. Review generated selectors and assertions before relying on the test; this local heuristic-based recorder does not call an external AI service.

To choose another URL or output file in PowerShell:

```powershell
$env:PLAYWRIGHT_RECORD_URL = "https://example.com"
$env:PLAYWRIGHT_RECORD_OUTPUT = "out/recordings/example.spec.ts"
npm run record
```

Run a generated test with:

```sh
npm run test:recordings -- "out/recordings/recorded-<timestamp>.spec.ts"
```

`npm test` runs the existing Playwright test suite. `npm run test:recordings` runs saved recordings from `out/recordings/`.
