# Playwright AI Recorder Guide

> This is a local, heuristic-based recorder. It does not connect to an AI service or send browser data to an external service.

## Start a new recording

1. Open PowerShell in the project folder:

   ```powershell
   cd "C:\Users\nithi\OneDrive\Desktop\PlayWright_TypeScript_2026"
   ```

2. Start the recorder:

   ```powershell
   npm run record
   ```

3. A Chrome window opens at `https://automationpractice.techwithjatin.com/`. Use the site as you normally would.
4. The terminal prints the locator it chose for each recorded action.
5. Close the browser window when you have finished. The recorder saves a Playwright test under `out/recordings/`, with a timestamp in the filename.

The recorder captures clicks, text entry, select changes, checkbox and radio changes, Enter presses, and scrolling. It prefers test IDs, labels, placeholders, and accessible roles/names for locators, then falls back to a CSS selector.

## Use the in-browser dashboard

While recording, a **Recorder Studio** panel is pinned to the top-right of the page. It updates as actions are captured. Use its tabs to inspect:

- **Overview** — recent steps and session counts.
- **Steps** — shows the complete generated Playwright code for each action, including variable declarations and the action command. Use **Edit** to change an action's locator or entered value; use **Remove** to delete an action. Each step has an **Include** checkbox, checked by default.
- **Locators** — use **Edit locator** to change a locator strategy and its value. Supported strategies are test ID, label, placeholder, role/name, text, and CSS selector.
- **Data** — variable names and captured values that will be used by the generated test.
- **Checks** — HTML validation attributes found on interacted form fields, plus controls for adding assertions.

Use the header recording controls at any time:

- **Start / Resume** starts capturing actions or resumes after a soft stop.
- **Soft stop** pauses capturing but leaves the page and current recording open. Resume whenever you are ready.
- **Hard stop & Save** finalizes the checked steps to the configured `.spec.ts` output and closes the browser.

In **Checks**, enter expected page text and select **Add text assertion** to add an `expect(...).toBeVisible()` check to the generated test. Select **Assert latest element is visible** to add a visibility assertion for the latest interacted element. Use the minus/plus control in the panel header to collapse or expand it. The panel is injected by the recorder and does not modify the website.

In **Steps**, uncheck any actions you do not want in the output, then select **Export selected** to download a runnable TypeScript test containing only the checked steps. The `.spec.ts` file automatically saved when you close Chrome also contains only checked steps.

## Run the test you recorded

Run all saved recordings:

```powershell
npm run test:recordings
```

To run one recording, add its path after `--`:

```powershell
npm run test:recordings -- "out/recordings/recorded-<timestamp>.spec.ts"
```

## Record a different website

Set the URL before starting the recorder:

```powershell
$env:PLAYWRIGHT_RECORD_URL = "https://example.com"
npm run record
```

The default output path is a timestamped file under `out/recordings/`. To choose a specific output filename instead:

```powershell
$env:PLAYWRIGHT_RECORD_URL = "https://example.com"
$env:PLAYWRIGHT_RECORD_OUTPUT = "out/recordings/example.spec.ts"
npm run record
```

Environment variables apply to the current PowerShell window. Remove an override when you want to use the default site or output path:

```powershell
Remove-Item Env:PLAYWRIGHT_RECORD_URL -ErrorAction SilentlyContinue
Remove-Item Env:PLAYWRIGHT_RECORD_OUTPUT -ErrorAction SilentlyContinue
```

## Review before running

Open the generated `.spec.ts` file and check that its locators, action order, and assertions are correct. The recorder suggests locators and reports HTML validation rules; it does not infer business requirements or automatically decide which assertions are correct. The recorded workflow may change site data (for example, adding an item to a cart), so review what it will do before replaying it.

Password values are not saved. The generated test uses `REPLACE_WITH_TEST_PASSWORD`; replace that placeholder with a safe test value before running the test. Avoid recording real credentials or personal information.

## Troubleshooting

- **Chrome does not open:** confirm dependencies are installed with `npm install`, and that Google Chrome is installed. The recorder launches Chrome using Playwright's `channel: 'chrome'`.
- **No test file appears:** close the opened browser window so the recorder can finish saving. Check the terminal for the output path or an error.
- **The generated test cannot find an element:** inspect the locator in the test and update it to a stable locator supported by the page, such as a label, role, or test ID.
