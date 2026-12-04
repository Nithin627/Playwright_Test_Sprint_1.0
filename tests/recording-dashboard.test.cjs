const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { after, before, test } = require('node:test');
const { chromium } = require('@playwright/test');
const { createVariableName, formatAction, generateTest, locatorFor, recorderInitScript, writeRecording } = require('../tools/record.cjs');

let browser;

before(async () => {
  browser = await chromium.launch({ channel: 'chrome', headless: true });
});

after(async () => {
  await browser?.close();
});

test('recorder dashboard shows live data and adds assertions to the test steps', async () => {
  const context = await browser.newContext({ acceptDownloads: true });
  const page = await context.newPage();
  const actions = [];
  const usedVariableNames = new Set();
  let nextRecordingId = 0;
  let recordingEnabled = true;
  let hardStopCalled = false;
  let resolveHardStop;
  const hardStopPromise = new Promise((resolve) => {
    resolveHardStop = resolve;
  });

  await page.route('http://recorder.test/**', (route) => route.fulfill({
    contentType: 'text/html',
    body: '<!doctype html><html><body><label for="query">Search terms</label><input id="query" name="query" placeholder="Search" required><button type="button">Continue</button><p>Search results</p></body></html>',
  }));
  await page.exposeBinding('__frameworkRecorder', (_source, action) => {
    if (!recordingEnabled) return null;
    const savedAction = { ...action };
    const previous = actions[actions.length - 1];
    const isUpdatedFill = savedAction.type === 'fill'
      && previous?.type === 'fill'
      && previous.elementKey === savedAction.elementKey;
    if (['fill', 'select'].includes(savedAction.type)) {
      savedAction.variableName = isUpdatedFill
        ? previous.variableName
        : createVariableName(savedAction, usedVariableNames);
    }
    if (!['assert-text', 'scroll'].includes(savedAction.type)) {
      savedAction.locator = locatorFor(savedAction);
    }
    savedAction.recordingId = isUpdatedFill ? previous.recordingId : ++nextRecordingId;
    if (isUpdatedFill) actions[actions.length - 1] = savedAction;
    else actions.push(savedAction);
    return savedAction;
  });
  await page.exposeBinding('__frameworkRecorderRemove', (_source, recordingId) => {
    const index = actions.findIndex((action) => action.recordingId === recordingId);
    if (index < 0) return false;
    actions.splice(index, 1);
    return true;
  });
  await page.exposeBinding('__frameworkRecorderInclude', (_source, recordingId, include) => {
    const action = actions.find((item) => item.recordingId === recordingId);
    if (!action) return null;
    action.include = include;
    return { ...action };
  });
  await page.exposeBinding('__frameworkRecorderEdit', (_source, recordingId, patch) => {
    const action = actions.find((item) => item.recordingId === recordingId);
    if (!action) return null;
    Object.assign(action, patch);
    if (action.locatorOverride) action.locator = locatorFor(action);
    return { ...action };
  });
  await page.exposeBinding('__frameworkRecorderExport', () => ({
    code: generateTest(actions.filter((action) => action.include !== false), 'http://recorder.test/'),
    filename: 'recorded-selected.spec.ts',
  }));
  await page.exposeBinding('__frameworkRecorderState', (_source, active) => {
    recordingEnabled = active === true;
    return recordingEnabled;
  });
  await page.exposeBinding('__frameworkRecorderHardStop', () => {
    hardStopCalled = true;
    resolveHardStop();
  });
  await page.exposeBinding('__frameworkRecorderReady', () => actions);
  await page.addInitScript(recorderInitScript);

  try {
    await page.goto('http://recorder.test/');
    await page.getByText('Recorder Studio').waitFor();
    await page.getByRole('button', { name: 'Steps' }).waitFor();
    await page.getByRole('button', { name: 'Soft stop' }).click();
    await page.getByPlaceholder('Search').fill('ignored');
    assert.equal(actions.length, 0);
    await page.getByRole('button', { name: 'Start / Resume' }).click();
    await page.getByPlaceholder('Search').fill('coat');

    await page.getByRole('button', { name: 'Locators' }).click();
    await page.getByText('page.getByLabel("Search terms", { exact: true })').waitFor();
    await page.getByRole('button', { name: 'Edit locator 1' }).click();
    await page.getByLabel('locator 1 locator strategy').selectOption('css');
    await page.getByLabel('locator 1 locator value').fill('#query');
    await page.getByRole('button', { name: 'Save changes' }).click();
    await page.getByText('page.locator("#query")', { exact: true }).waitFor();

    await page.getByRole('button', { name: 'Continue', exact: true }).click();

    await page.getByRole('button', { name: 'Steps' }).click();
    await page.getByText('const searchTerms = "coat";\nawait page.locator("#query").fill(searchTerms);').waitFor();
    await page.getByText('await page.getByRole("button", { name: "Continue", exact: true }).click();').waitFor();
    await page.getByLabel('Include step 1 in export').uncheck();
    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Export selected' }).click();
    const download = await downloadPromise;
    const stream = await download.createReadStream();
    let exportedCode = '';
    for await (const chunk of stream) exportedCode += chunk.toString();
    assert.match(exportedCode, /getByRole\("button", \{ name: "Continue", exact: true \}\)\.click\(\)/);
    assert.doesNotMatch(exportedCode, /searchTerms|\.fill\(/);

    await page.getByRole('button', { name: 'Edit step 1' }).click();
    await page.getByLabel('step 1 action value').fill('hoodie');
    await page.getByRole('button', { name: 'Save changes' }).click();
    await page.getByText('const searchTerms = "hoodie";\nawait page.locator("#query").fill(searchTerms);').waitFor();

    await page.getByRole('button', { name: 'Data' }).click();
    await page.getByText('const searchTerms = "hoodie";').waitFor();
    await page.getByRole('button', { name: 'Checks' }).click();
    await page.getByText('type: text · required').waitFor();

    await page.getByLabel('Expected text to assert').fill('Search results');
    await page.getByRole('button', { name: 'Add text assertion' }).click();
    await page.getByText('await expect(page.getByText("Search results", { exact: true })).toBeVisible();').waitFor();
    assert.equal(formatAction(actions[0]), 'await page.locator("#query").fill(searchTerms);');

    await page.getByRole('button', { name: 'Steps' }).click();
    await page.getByRole('button', { name: 'Remove step 1' }).click();
    await page.getByText('01 · click').waitFor();

    assert.equal(actions.length, 2);
    assert.equal(actions[0].type, 'click');
    assert.equal(formatAction(actions[0]), 'await page.getByRole("button", { name: "Continue", exact: true }).click();');
    assert.equal(actions[1].type, 'assert-text');
    assert.equal(formatAction(actions[1]), 'await expect(page.getByText("Search results", { exact: true })).toBeVisible();');
    await page.getByRole('button', { name: 'Data' }).click();
    await page.getByText('Text or selection values will appear here when entered.').waitFor();

    await page.getByRole('button', { name: 'Hard stop & Save' }).click();
    await hardStopPromise;
    assert.equal(hardStopCalled, true);
    await page.getByText('Saving', { exact: true }).waitFor();
  } finally {
    await context.close();
  }
});

test('variable names are valid and unique JavaScript identifiers', () => {
  const usedNames = new Set();
  assert.equal(createVariableName({ label: 'Search Query' }, usedNames), 'searchQuery');
  assert.equal(createVariableName({ label: 'Search Query' }, usedNames), 'searchQuery2');
  assert.equal(createVariableName({ label: 'class' }, usedNames), 'class2');
});

test('generated test includes only selected actions', () => {
  const code = generateTest([
    { type: 'click', locatorOverride: { kind: 'text', value: 'Keep' }, include: true },
    { type: 'click', locatorOverride: { kind: 'text', value: 'Skip' }, include: false },
  ], 'https://example.com');

  assert.match(code, /getByText\("Keep", \{ exact: true \}\)/);
  assert.doesNotMatch(code, /getByText\("Skip", \{ exact: true \}\)/);
});

test('saved recording writes only selected actions', async () => {
  const tempDirectory = await fs.mkdtemp(path.join(os.tmpdir(), 'pw-recorder-'));
  const outputPath = path.join(tempDirectory, 'recorded.spec.ts');
  try {
    const includedCount = await writeRecording([
      { type: 'click', locatorOverride: { kind: 'text', value: 'Keep' }, include: true },
      { type: 'click', locatorOverride: { kind: 'text', value: 'Skip' }, include: false },
    ], 'https://example.com', outputPath);
    const content = await fs.readFile(outputPath, 'utf8');
    assert.equal(includedCount, 1);
    assert.match(content, /getByText\("Keep", \{ exact: true \}\)/);
    assert.doesNotMatch(content, /getByText\("Skip", \{ exact: true \}\)/);
  } finally {
    await fs.rm(tempDirectory, { recursive: true, force: true });
  }
});
