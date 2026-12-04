const fs = require('node:fs/promises');
const path = require('node:path');
const { chromium } = require('@playwright/test');

const startUrl = process.env.PLAYWRIGHT_RECORD_URL || 'https://automationpractice.techwithjatin.com/';
const defaultOutputPath = `out/recordings/recorded-${new Date().toISOString().replace(/[:.]/g, '-')}.spec.ts`;
const outputPath = path.resolve(process.env.PLAYWRIGHT_RECORD_OUTPUT || defaultOutputPath);
const steps = [];

function locatorFor(action) {
  if (action.locatorOverride) {
    const { kind, value, role } = action.locatorOverride;
    if (kind === 'testId') return `page.getByTestId(${JSON.stringify(value)})`;
    if (kind === 'label') return `page.getByLabel(${JSON.stringify(value)}, { exact: true })`;
    if (kind === 'placeholder') return `page.getByPlaceholder(${JSON.stringify(value)}, { exact: true })`;
    if (kind === 'text') return `page.getByText(${JSON.stringify(value)}, { exact: true })`;
    if (kind === 'role') return `page.getByRole(${JSON.stringify(role)}, { name: ${JSON.stringify(value)}, exact: true })`;
    return `page.locator(${JSON.stringify(value)})`;
  }

  if (action.testId) {
    return `page.getByTestId(${JSON.stringify(action.testId)})`;
  }

  if (action.label) {
    return `page.getByLabel(${JSON.stringify(action.label)}, { exact: true })`;
  }

  if (action.placeholder) {
    return `page.getByPlaceholder(${JSON.stringify(action.placeholder)}, { exact: true })`;
  }

  if (action.role && action.name) {
    return `page.getByRole(${JSON.stringify(action.role)}, { name: ${JSON.stringify(action.name)}, exact: true })`;
  }

  return `page.locator(${JSON.stringify(action.css)})`;
}

function formatAction(action) {
  const locator = locatorFor(action);

  if (action.type === 'assert-text') {
    return `await expect(page.getByText(${JSON.stringify(action.value)}, { exact: true })).toBeVisible();`;
  }

  if (action.type === 'assert-visible') {
    return `await expect(${locator}).toBeVisible();`;
  }

  switch (action.type) {
    case 'click':
      return `await ${locator}.click();`;
    case 'fill':
      return `await ${locator}.fill(${action.variableName});`;
    case 'select':
      return `await ${locator}.selectOption(${action.variableName});`;
    case 'check':
      return `await ${locator}.check();`;
    case 'uncheck':
      return `await ${locator}.uncheck();`;
    case 'press':
      return `await ${locator}.press(${JSON.stringify(action.value)});`;
    case 'scroll':
      return `await page.evaluate(({ x, y }) => window.scrollTo(x, y), ${JSON.stringify({ x: action.x, y: action.y })});`;
    default:
      throw new Error(`Unsupported recorded action: ${action.type}`);
  }
}

function generateTest(actions, startUrl) {
  const includedActions = actions.filter((action) => action.include !== false);
  return [
    `import { ${includedActions.some((action) => action.type.startsWith('assert-')) ? 'expect, test' : 'test'} } from '@playwright/test';`,
    '',
    "test('recorded browser journey', async ({ page }) => {",
    `  await page.goto(${JSON.stringify(startUrl)});`,
    ...includedActions.map((action) => [
      ...(action.variableName ? [`  const ${action.variableName} = ${JSON.stringify(action.value)};`] : []),
      `  ${formatAction(action)}`,
    ]).flat(),
    '});',
    '',
  ].join('\n');
}

async function writeRecording(actions, startUrl, outputPath) {
  const includedActions = actions.filter((action) => action.include !== false);
  const generatedTest = generateTest(includedActions, startUrl);
  await fs.mkdir(path.dirname(outputPath), { recursive: true });
  await fs.writeFile(outputPath, generatedTest, 'utf8');
  return includedActions.length;
}

function createVariableName(action, usedNames) {
  const hint = action.label || action.name || action.placeholder || action.nameAttribute || action.id || 'value';
  const baseName = hint
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .split(/[^a-zA-Z0-9]+/)
    .filter(Boolean)
    .map((part, index) => index === 0
      ? part.toLowerCase()
      : `${part.charAt(0).toUpperCase()}${part.slice(1)}`)
    .join('') || 'value';
  let variableName = /^[a-zA-Z_$]/.test(baseName) ? baseName : `value${baseName}`;
  const reservedNames = new Set([
    'await', 'break', 'case', 'catch', 'class', 'const', 'continue', 'debugger', 'default',
    'delete', 'do', 'else', 'enum', 'export', 'extends', 'false', 'finally', 'for', 'function',
    'if', 'implements', 'import', 'in', 'instanceof', 'interface', 'let', 'new', 'null',
    'package', 'private', 'protected', 'public', 'return', 'static', 'super', 'switch',
    'this', 'throw', 'true', 'try', 'typeof', 'var', 'void', 'while', 'with', 'yield',
    'page', 'test', 'expect',
  ]);
  let suffix = 2;
  while (usedNames.has(variableName) || reservedNames.has(variableName)) {
    variableName = `${baseName}${suffix}`;
    suffix += 1;
  }
  usedNames.add(variableName);
  return variableName;
}

function recorderInitScript() {
  const elementKeys = new WeakMap();
  const documentKey = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  let nextElementKey = 0;
  let nextActionId = 0;
  let recorderHost;
  let isRecording = true;

  const mountRecorder = () => {
    if (recorderHost || !document.documentElement) return;

    recorderHost = document.createElement('div');
    recorderHost.setAttribute('data-framework-recorder-ui', 'true');
    recorderHost.style.cssText = 'all:initial; position:fixed; z-index:2147483647; inset:0 16px auto auto;';
    const shadow = recorderHost.attachShadow({ mode: 'open' });
    shadow.innerHTML = `
      <style>
        :host { all: initial; color-scheme: dark; font-family: Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; }
        * { box-sizing: border-box; }
        .panel { width: min(390px, calc(100vw - 24px)); height: min(640px, calc(100vh - 24px)); margin-top: 12px; display: flex; flex-direction: column; overflow: hidden; color: #e5e7eb; background: #10151f; border: 1px solid #293346; border-radius: 16px; box-shadow: 0 20px 60px #0009, 0 2px 8px #0006; font-size: 13px; }
        .header { padding: 15px 16px 12px; background: linear-gradient(135deg, #18243a, #121a29 72%); border-bottom: 1px solid #293346; }
        .brand-row, .title-row, .tabs, .stats, .assert-row { display: flex; align-items: center; }
        .brand-row { justify-content: space-between; }
        .brand { display: flex; gap: 9px; align-items: center; font-weight: 700; font-size: 14px; letter-spacing: .1px; }
        .brand-mark { display: grid; width: 28px; height: 28px; place-items: center; color: #fff; background: linear-gradient(135deg, #7c5cff, #3c9eff); border-radius: 9px; font-size: 15px; }
        .live { display: flex; align-items: center; gap: 6px; color: #86efac; font-size: 11px; font-weight: 650; text-transform: uppercase; letter-spacing: .7px; }
        .live:before { content: ""; width: 7px; height: 7px; background: #4ade80; border-radius: 50%; box-shadow: 0 0 0 3px #4ade8022; }
        .subtitle { margin: 10px 0 0; color: #9aa8be; font-size: 12px; }
        .stats { gap: 8px; padding: 11px 14px; }
        .stat { flex: 1; min-width: 0; padding: 8px 9px; background: #171f2d; border: 1px solid #263247; border-radius: 10px; }
        .stat strong { display: block; color: #f8fafc; font-size: 17px; line-height: 1.1; }
        .stat span { display: block; margin-top: 3px; color: #91a0b7; font-size: 10px; }
        .tabs { gap: 3px; padding: 0 12px 10px; border-bottom: 1px solid #263247; }
        button { border: 0; font: inherit; cursor: pointer; }
        .tab { flex: 1; padding: 8px 4px; color: #98a6bb; background: transparent; border-radius: 8px; font-size: 11px; }
        .tab.active { color: #fff; background: #27334a; }
        .content { flex: 1; overflow: auto; padding: 13px; scrollbar-color: #3a4962 #10151f; }
        .section-title { margin: 0 0 9px; color: #f3f6fb; font-size: 12px; font-weight: 700; }
        .hint { margin: 0 0 12px; color: #9aa8be; font-size: 11px; line-height: 1.5; }
        .card { margin-bottom: 8px; padding: 10px; background: #151d2a; border: 1px solid #263247; border-radius: 10px; }
        .card-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 6px; }
        .step-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
        .step-actions { display: flex; align-items: center; gap: 5px; }
        .steps-toolbar { display: flex; justify-content: space-between; align-items: center; gap: 8px; margin-bottom: 10px; }
        .steps-toolbar .section-title { margin: 0; }
        .step-selection { display: inline-flex; align-items: center; gap: 5px; color: #aebbd0; font-size: 10px; white-space: nowrap; cursor: pointer; }
        .step-selection input { width: 14px; height: 14px; accent-color: #8b75ff; cursor: pointer; }
        .export-button { padding: 7px 10px; color: #fff; background: #347d69; border: 1px solid #53a28a; border-radius: 8px; font-size: 10px; font-weight: 700; }
        .export-button:hover { background: #3d977d; }
        .export-button:disabled { color: #77849a; background: #202a39; border-color: #344056; cursor: not-allowed; }
        .record-controls { display: flex; gap: 6px; margin-top: 11px; }
        .record-controls button { flex: 1; padding: 7px 5px; color: #e5e7eb; border: 1px solid transparent; border-radius: 8px; font-size: 10px; font-weight: 700; }
        .start-recording { background: #287454; border-color: #39966d !important; }
        .soft-stop { background: #59451d; border-color: #80652b !important; }
        .hard-stop { background: #762d39; border-color: #a33b4b !important; }
        .record-controls button:disabled { opacity: .45; cursor: not-allowed; }
        .panel.paused .live { color: #fcd34d; }
        .panel.paused .live:before { background: #fbbf24; box-shadow: 0 0 0 3px #fbbf2422; }
        .edit-button { padding: 5px 8px; color: #c4b5fd; background: #6d4aff22; border: 1px solid #755cff55; border-radius: 7px; font-size: 10px; font-weight: 650; }
        .edit-button:hover { color: #fff; background: #5940c8; }
        .remove-step { padding: 5px 8px; color: #fecaca; background: #7f1d1d55; border: 1px solid #ef444455; border-radius: 7px; font-size: 10px; font-weight: 650; }
        .remove-step:hover { color: #fff; background: #b91c1c; }
        .remove-step:disabled { color: #77849a; background: #202a39; border-color: #344056; cursor: wait; }
        .badge { padding: 3px 7px; color: #c4b5fd; background: #6d4aff22; border: 1px solid #755cff55; border-radius: 99px; font-size: 10px; font-weight: 700; }
        .meta { color: #8d9bb1; font-size: 10px; }
        code { display: block; overflow-wrap: anywhere; white-space: pre-wrap; padding: 7px 8px; color: #a5d8ff; background: #0c121c; border-radius: 7px; font: 11px/1.5 "Cascadia Code", Consolas, monospace; }
        .value { display: block; margin-top: 5px; color: #cbd5e1; overflow-wrap: anywhere; font: 11px/1.5 "Cascadia Code", Consolas, monospace; }
        .empty { padding: 23px 12px; color: #8291a8; text-align: center; line-height: 1.6; }
        .footer { display: flex; justify-content: space-between; align-items: center; padding: 9px 14px; color: #8593a9; background: #0e131c; border-top: 1px solid #263247; font-size: 10px; }
        .form-label { display: block; margin: 12px 0 6px; color: #b9c5d6; font-size: 11px; }
        .text-input { width: 100%; padding: 9px 10px; color: #f8fafc; background: #0c121c; border: 1px solid #35435a; border-radius: 8px; outline: none; font: inherit; }
        .text-input:focus { border-color: #8b75ff; box-shadow: 0 0 0 3px #8b75ff24; }
        .select-input { width: 100%; padding: 9px 10px; color: #f8fafc; background: #0c121c; border: 1px solid #35435a; border-radius: 8px; outline: none; font: inherit; }
        .edit-actions { display: flex; gap: 7px; margin-top: 10px; }
        .edit-actions button { flex: 1; }
        .primary, .secondary { padding: 8px 10px; color: #fff; border-radius: 8px; font-size: 11px; font-weight: 650; }
        .primary { background: #6d55e8; }
        .primary:hover { background: #806af2; }
        .secondary { margin-top: 8px; background: #26334a; }
        .assert-row { gap: 7px; margin-top: 8px; }
        .assert-row .primary { flex: 0 0 auto; }
        .disclaimer { margin-top: 12px; padding: 9px; color: #aab5c7; background: #221e16; border: 1px solid #554322; border-radius: 8px; font-size: 10px; line-height: 1.5; }
        .collapsed { width: auto; height: auto; }
        .collapsed .header { padding: 10px 12px; border: 0; border-radius: 14px; }
        .collapsed .subtitle, .collapsed .stats, .collapsed .tabs, .collapsed .content, .collapsed .footer { display: none; }
        .collapse { padding: 4px 7px; color: #cbd5e1; background: #29364b; border-radius: 7px; font-size: 11px; }
        @media (max-width: 520px) { .panel { width: min(360px, calc(100vw - 16px)); height: min(580px, calc(100vh - 16px)); margin-top: 8px; } }
      </style>
      <section class="panel" aria-label="Playwright recorder dashboard">
        <header class="header">
          <div class="brand-row">
            <div class="brand"><span class="brand-mark">✦</span><span>Recorder Studio</span></div>
            <div class="title-row"><span class="live" aria-live="polite">Recording</span><button class="collapse" type="button" aria-label="Collapse dashboard">−</button></div>
          </div>
          <p class="subtitle">Live actions, locators & test insights</p>
          <div class="record-controls" aria-label="Recording controls">
            <button class="start-recording" type="button">Start / Resume</button>
            <button class="soft-stop" type="button">Soft stop</button>
            <button class="hard-stop" type="button">Hard stop &amp; Save</button>
          </div>
        </header>
        <div class="stats"></div>
        <nav class="tabs" aria-label="Recorder views"></nav>
        <main class="content"></main>
        <footer class="footer"><span>Local session · Nothing uploaded</span><span class="saved-count">0 steps</span></footer>
      </section>`;

    const panel = shadow.querySelector('.panel');
    const tabs = shadow.querySelector('.tabs');
    const content = shadow.querySelector('.content');
    const stats = shadow.querySelector('.stats');
    const savedCount = shadow.querySelector('.saved-count');
    const collapse = shadow.querySelector('.collapse');
    const recordingStatus = shadow.querySelector('.live');
    const startRecording = shadow.querySelector('.start-recording');
    const softStop = shadow.querySelector('.soft-stop');
    const hardStop = shadow.querySelector('.hard-stop');
    const views = ['Overview', 'Steps', 'Locators', 'Data', 'Checks'];
    let activeView = 'Overview';
    let actions = [];
    let editingRecordingId = null;
    let collapsed = false;
    const appendText = (parent, tag, className, text) => {
      const element = document.createElement(tag);
      if (className) element.className = className;
      element.textContent = text;
      parent.append(element);
      return element;
    };
    const emptyState = (message) => appendText(content, 'div', 'empty', message);
    const card = () => appendText(content, 'article', 'card', '');
    const updateRecordingUi = (active) => {
      isRecording = active;
      recordingStatus.textContent = active ? 'Recording' : 'Paused';
      panel.classList.toggle('paused', !active);
      startRecording.disabled = active;
      softStop.disabled = !active;
    };
    updateRecordingUi(true);
    startRecording.addEventListener('click', () => {
      updateRecordingUi(true);
      window.__frameworkRecorderState(true).catch((error) => {
        updateRecordingUi(false);
        console.error('Recorder could not resume:', error);
      });
    });
    softStop.addEventListener('click', () => {
      updateRecordingUi(false);
      window.__frameworkRecorderState(false).catch((error) => {
        updateRecordingUi(true);
        console.error('Recorder could not pause:', error);
      });
    });
    hardStop.addEventListener('click', () => {
      updateRecordingUi(false);
      startRecording.disabled = true;
      softStop.disabled = true;
      hardStop.disabled = true;
      recordingStatus.textContent = 'Saving';
      window.__frameworkRecorderHardStop().catch((error) => {
        hardStop.disabled = false;
        recordingStatus.textContent = 'Save failed';
        console.error('Recorder could not hard stop and save:', error);
      });
    });
    const actionTitle = (action) => action.type === 'assert-text'
      ? `Expect text: ${action.value}`
      : action.type === 'assert-visible'
        ? 'Assert element is visible'
        : action.type === 'scroll'
          ? `Scroll to (${action.x}, ${action.y})`
          : `${action.type}${action.name || action.label || action.placeholder ? ` · ${action.name || action.label || action.placeholder}` : ''}`;
    const playwrightStep = (action) => {
      const locator = action.locator || (action.type === 'assert-text'
        ? `page.getByText(${JSON.stringify(action.value)}, { exact: true })`
        : '');
      switch (action.type) {
        case 'assert-text':
          return `await expect(${locator}).toBeVisible();`;
        case 'assert-visible':
          return `await expect(${locator}).toBeVisible();`;
        case 'click':
          return `await ${locator}.click();`;
        case 'fill':
          return `await ${locator}.fill(${action.variableName});`;
        case 'select':
          return `await ${locator}.selectOption(${action.variableName});`;
        case 'check':
          return `await ${locator}.check();`;
        case 'uncheck':
          return `await ${locator}.uncheck();`;
        case 'press':
          return `await ${locator}.press(${JSON.stringify(action.value)});`;
        case 'scroll':
          return `await page.evaluate(({ x, y }) => window.scrollTo(x, y), ${JSON.stringify({ x: action.x, y: action.y })});`;
        default:
          return `// Unsupported action: ${action.type}`;
      }
    };
    const stepSource = (action) => [
      ...(action.variableName ? [`const ${action.variableName} = ${JSON.stringify(action.value)};`] : []),
      playwrightStep(action),
    ].join('\n');
    const validationSummary = (validation) => {
      if (!validation) return 'No form rules detected';
      const rules = [`type: ${validation.type || 'text'}`];
      if (validation.required) rules.push('required');
      if (validation.pattern) rules.push(`pattern: ${validation.pattern}`);
      if (validation.minLength !== null) rules.push(`min length: ${validation.minLength}`);
      if (validation.maxLength !== null) rules.push(`max length: ${validation.maxLength}`);
      if (validation.min !== null) rules.push(`min: ${validation.min}`);
      if (validation.max !== null) rules.push(`max: ${validation.max}`);
      if (rules.length === 1) rules.push('no HTML constraints');
      return rules.join(' · ');
    };
    const locatorOptions = [
      ['testId', 'Test ID'],
      ['label', 'Label'],
      ['placeholder', 'Placeholder'],
      ['role', 'Role and accessible name'],
      ['text', 'Text'],
      ['css', 'CSS selector'],
    ];
    const locatorDetails = (action) => {
      if (action.locatorOverride) return { ...action.locatorOverride };
      if (action.testId) return { kind: 'testId', value: action.testId, role: '' };
      if (action.label) return { kind: 'label', value: action.label, role: '' };
      if (action.placeholder) return { kind: 'placeholder', value: action.placeholder, role: '' };
      if (action.role && action.name) return { kind: 'role', value: action.name, role: action.role };
      return { kind: 'css', value: action.css || '', role: '' };
    };
    const appendEditor = (container, action, mode) => {
      const editor = appendText(container, 'div', 'edit-form', '');
      const editsLocator = !['scroll', 'assert-text'].includes(action.type);
      let strategy;
      let locatorValue;
      let roleSelect;
      let locatorValueLabel;
      if (editsLocator) {
        appendText(editor, 'div', 'meta', 'Locator');
        const locatorLabel = appendText(editor, 'label', 'form-label', 'Locator strategy');
        strategy = document.createElement('select');
        strategy.className = 'select-input';
        strategy.setAttribute('aria-label', `${mode} locator strategy`);
        for (const [value, label] of locatorOptions) {
          const option = document.createElement('option');
          option.value = value;
          option.textContent = label;
          strategy.append(option);
        }
        const initialLocator = locatorDetails(action);
        strategy.value = initialLocator.kind;
        locatorLabel.append(strategy);
        locatorValueLabel = appendText(editor, 'label', 'form-label', 'Locator value');
        locatorValue = document.createElement('input');
        locatorValue.className = 'text-input';
        locatorValue.setAttribute('aria-label', `${mode} locator value`);
        locatorValueLabel.append(locatorValue);
      }
      let valueInput;
      if (['fill', 'select', 'press', 'assert-text'].includes(action.type)) {
        const valueLabel = appendText(editor, 'label', 'form-label', action.type === 'assert-text' ? 'Expected text' : 'Action value');
        valueInput = document.createElement('input');
        valueInput.className = 'text-input';
        valueInput.setAttribute('aria-label', `${mode} action value`);
        valueInput.value = action.value;
        valueLabel.append(valueInput);
      }
      let updateLocatorInputs = () => {};
      if (editsLocator) {
        updateLocatorInputs = () => {
          const kind = strategy.value;
          const initialLocator = locatorDetails(action);
          locatorValue.value = kind === 'testId' ? action.testId || ''
            : kind === 'label' ? action.label || ''
              : kind === 'placeholder' ? action.placeholder || ''
                : kind === 'role' ? action.name || ''
                  : kind === 'text' ? action.name || ''
                    : initialLocator.kind === kind ? initialLocator.value : action.css || '';
          locatorValue.placeholder = kind === 'css' ? '#search_query_top' : kind === 'role' ? 'Accessible name' : 'Enter locator value';
          locatorValueLabel.firstChild.textContent = kind === 'css' ? 'CSS selector'
            : kind === 'testId' ? 'Test ID'
              : kind === 'role' ? 'Accessible name'
                : kind === 'text' ? 'Text to locate'
                  : `${kind.charAt(0).toUpperCase()}${kind.slice(1)} value`;
          roleSelect?.closest('label')?.remove();
          roleSelect = null;
          if (kind === 'role') {
            const roleLabel = appendText(editor, 'label', 'form-label', 'Accessible role');
            roleSelect = document.createElement('select');
            roleSelect.className = 'select-input';
            roleSelect.setAttribute('aria-label', `${mode} accessible role`);
            for (const role of ['button', 'link', 'textbox', 'searchbox', 'checkbox', 'radio', 'combobox', 'listbox', 'heading', 'img', 'tab']) {
              const option = document.createElement('option');
              option.value = role;
              option.textContent = role;
              roleSelect.append(option);
            }
            roleSelect.value = initialLocator.kind === 'role' ? initialLocator.role : action.role || 'button';
            roleLabel.append(roleSelect);
          }
        };
        strategy.addEventListener('change', updateLocatorInputs);
        updateLocatorInputs();
      }
      let xInput;
      let yInput;
      if (action.type === 'scroll') {
        for (const [axis, currentValue] of [['x', action.x], ['y', action.y]]) {
          const coordinateLabel = appendText(editor, 'label', 'form-label', `Scroll ${axis.toUpperCase()}`);
          const coordinateInput = document.createElement('input');
          coordinateInput.type = 'number';
          coordinateInput.className = 'text-input';
          coordinateInput.setAttribute('aria-label', `${mode} scroll ${axis}`);
          coordinateInput.value = String(currentValue);
          coordinateLabel.append(coordinateInput);
          if (axis === 'x') xInput = coordinateInput;
          else yInput = coordinateInput;
        }
      }
      const buttons = appendText(editor, 'div', 'edit-actions', '');
      const save = appendText(buttons, 'button', 'primary', 'Save changes');
      save.type = 'button';
      save.addEventListener('click', () => {
        const patch = {};
        if (editsLocator) {
          const locator = { kind: strategy.value, value: locatorValue.value.trim() };
          if (strategy.value === 'role') locator.role = roleSelect.value;
          if (!locator.value) {
            locatorValue.focus();
            return;
          }
          patch.locatorOverride = locator;
        }
        if (valueInput) patch.value = valueInput.value;
        if (action.type === 'scroll') {
          patch.x = Number(xInput.value);
          patch.y = Number(yInput.value);
        }
        window.__frameworkRecorderEdit(action.recordingId, patch).then((updatedAction) => {
          if (!updatedAction) throw new Error(`Recorded step ${action.recordingId} no longer exists.`);
          actions = actions.map((current) => current.recordingId === updatedAction.recordingId ? updatedAction : current);
          editingRecordingId = null;
          render();
        }).catch((error) => console.error('Recorder could not edit this step:', error));
      });
      const cancel = appendText(buttons, 'button', 'secondary', 'Cancel');
      cancel.type = 'button';
      cancel.addEventListener('click', () => {
        editingRecordingId = null;
        render();
      });
    };
    const render = () => {
      tabs.replaceChildren();
      for (const view of views) {
        const button = appendText(tabs, 'button', `tab${activeView === view ? ' active' : ''}`, view);
        button.type = 'button';
        button.addEventListener('click', () => {
          activeView = view;
          render();
        });
      }

      stats.replaceChildren();
      const fills = actions.filter((action) => action.type === 'fill' || action.type === 'select').length;
      const assertions = actions.filter((action) => action.type.startsWith('assert-')).length;
      for (const [count, label] of [[actions.length, 'steps'], [fills, 'variables'], [assertions, 'assertions']]) {
        const stat = appendText(stats, 'div', 'stat', '');
        appendText(stat, 'strong', '', String(count));
        appendText(stat, 'span', '', label);
      }
      savedCount.textContent = `${actions.length} ${actions.length === 1 ? 'step' : 'steps'}`;
      content.replaceChildren();

      if (activeView === 'Overview') {
        appendText(content, 'h3', 'section-title', 'Session overview');
        appendText(content, 'p', 'hint', 'Use the page as usual. Actions and suggested Playwright locators appear here as they happen.');
        if (!actions.length) emptyState('Waiting for your first interaction…');
        else {
          for (const action of actions.slice(-5).reverse()) {
            const item = card();
            appendText(item, 'div', 'card-head', '');
            item.querySelector('.card-head').append(
              Object.assign(document.createElement('span'), { className: 'badge', textContent: action.type }),
              Object.assign(document.createElement('span'), { className: 'meta', textContent: action.variableName ? `const ${action.variableName}` : '' }),
            );
            appendText(item, 'code', '', stepSource(action));
          }
        }
      } else if (activeView === 'Steps') {
        const toolbar = appendText(content, 'div', 'steps-toolbar', '');
        appendText(toolbar, 'h3', 'section-title', 'Recorded actions');
        const exportButton = appendText(toolbar, 'button', 'export-button', 'Export selected');
        exportButton.type = 'button';
        exportButton.disabled = !actions.some((action) => action.include !== false);
        exportButton.addEventListener('click', () => {
          window.__frameworkRecorderExport().then(({ code, filename }) => {
            const blob = new Blob([code], { type: 'text/typescript;charset=utf-8' });
            const url = URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = url;
            link.download = filename;
            link.click();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
          }).catch((error) => console.error('Recorder could not export selected steps:', error));
        });
        appendText(content, 'p', 'hint', 'Check the actions to include in the exported Playwright test.');
        if (!actions.length) emptyState('No recorded actions yet.');
        for (const [index, action] of actions.entries()) {
          const item = card();
          const head = appendText(item, 'div', 'step-head', '');
          appendText(head, 'span', 'badge', `${String(index + 1).padStart(2, '0')} · ${action.type}`);
          const controls = appendText(head, 'div', 'step-actions', '');
          const includeLabel = appendText(controls, 'label', 'step-selection', '');
          const includeCheckbox = document.createElement('input');
          includeCheckbox.type = 'checkbox';
          includeCheckbox.checked = action.include !== false;
          includeCheckbox.setAttribute('aria-label', `Include step ${index + 1} in export`);
          includeLabel.append(includeCheckbox, document.createTextNode('Include'));
          includeCheckbox.addEventListener('change', () => {
            window.__frameworkRecorderInclude(action.recordingId, includeCheckbox.checked).then((updatedAction) => {
              if (!updatedAction) throw new Error(`Recorded step ${action.recordingId} no longer exists.`);
              actions = actions.map((current) => current.recordingId === updatedAction.recordingId ? updatedAction : current);
              render();
            }).catch((error) => console.error('Recorder could not update step export selection:', error));
          });
          const editButton = appendText(controls, 'button', 'edit-button', 'Edit');
          editButton.type = 'button';
          editButton.setAttribute('aria-label', `Edit step ${index + 1}`);
          editButton.addEventListener('click', () => {
            editingRecordingId = action.recordingId;
            render();
          });
          const removeButton = appendText(head, 'button', 'remove-step', 'Remove');
          removeButton.type = 'button';
          removeButton.setAttribute('aria-label', `Remove step ${index + 1}`);
          removeButton.disabled = action.recordingId === undefined;
          controls.append(removeButton);
          removeButton.addEventListener('click', () => {
            if (action.recordingId === undefined) return;
            window.__frameworkRecorderRemove(action.recordingId).then((removed) => {
              if (!removed) throw new Error(`Recorded step ${action.recordingId} no longer exists.`);
              actions = actions.filter((current) => current.recordingId !== action.recordingId);
              render();
            }).catch((error) => console.error('Recorder could not remove this step:', error));
          });
          if (action.variableName) appendText(item, 'div', 'meta', `const ${action.variableName}`);
          appendText(item, 'code', '', stepSource(action));
          if (action.recordingId === editingRecordingId) appendEditor(item, action, `step ${index + 1}`);
        }
      } else if (activeView === 'Locators') {
        appendText(content, 'h3', 'section-title', 'Suggested Playwright locators');
        appendText(content, 'p', 'hint', 'Priority: test ID → label → placeholder → accessible role/name → CSS selector.');
        const locatorActions = actions.filter((action) => action.locator);
        if (!locatorActions.length) emptyState('Interact with an element to see its locator.');
        for (const action of locatorActions) {
          const item = card();
          appendText(item, 'div', 'meta', actionTitle(action));
          appendText(item, 'code', '', action.locator);
          const editButton = appendText(item, 'button', 'edit-button', 'Edit locator');
          editButton.type = 'button';
          editButton.setAttribute('aria-label', `Edit locator ${actions.indexOf(action) + 1}`);
          editButton.addEventListener('click', () => {
            editingRecordingId = action.recordingId;
            render();
          });
          if (action.recordingId === editingRecordingId) appendEditor(item, action, `locator ${actions.indexOf(action) + 1}`);
        }
      } else if (activeView === 'Data') {
        appendText(content, 'h3', 'section-title', 'Captured variables');
        appendText(content, 'p', 'hint', 'Values are held in this local recorder session and written into the generated test as variables.');
        const dataActions = actions.filter((action) => action.variableName);
        if (!dataActions.length) emptyState('Text or selection values will appear here when entered.');
        for (const action of dataActions) {
          const item = card();
          appendText(item, 'div', 'meta', `${action.variableName} · ${action.name || action.label || action.placeholder || 'Page input'}`);
          appendText(item, 'code', '', `const ${action.variableName} = ${JSON.stringify(action.value)};`);
        }
      } else {
        appendText(content, 'h3', 'section-title', 'Assertions & validations');
        appendText(content, 'p', 'hint', 'Assertions are added to the generated test. Validation rules below are read from the page markup.');
        const assertionActions = actions.filter((action) => action.type.startsWith('assert-'));
        if (assertionActions.length) {
          for (const action of assertionActions) {
            appendText(card(), 'code', '', action.type === 'assert-text'
              ? `await expect(page.getByText(${JSON.stringify(action.value)}, { exact: true })).toBeVisible();`
              : `await expect(${action.locator}).toBeVisible();`);
          }
        } else {
          appendText(content, 'div', 'meta', 'No assertions added yet.');
        }
        const inputLabel = appendText(content, 'label', 'form-label', 'Expected text to assert');
        const input = document.createElement('input');
        input.className = 'text-input';
        input.placeholder = 'e.g. 0 results have been found.';
        input.setAttribute('aria-label', 'Expected text to assert');
        inputLabel.append(input);
        const row = appendText(content, 'div', 'assert-row', '');
        const addText = appendText(row, 'button', 'primary', 'Add text assertion');
        addText.type = 'button';
        addText.addEventListener('click', () => {
          const value = input.value.trim();
          if (!value) {
            input.focus();
            return;
          }
          submitAssertion({ type: 'assert-text', value });
          input.value = '';
        });
        const lastElementAction = [...actions].reverse().find((action) => action.locator && !action.type.startsWith('assert-'));
        if (lastElementAction) {
          const addVisible = appendText(content, 'button', 'secondary', 'Assert latest element is visible');
          addVisible.type = 'button';
          addVisible.addEventListener('click', () => {
            submitAssertion({
              type: 'assert-visible',
              role: lastElementAction.role,
              name: lastElementAction.name,
              label: lastElementAction.label,
              placeholder: lastElementAction.placeholder,
              testId: lastElementAction.testId,
              css: lastElementAction.css,
              locator: lastElementAction.locator,
              elementKey: lastElementAction.elementKey,
            });
          });
        }
        const validationActions = actions.filter((action) => action.validation && action.elementKey);
        const seen = new Set();
        for (const action of validationActions) {
          if (seen.has(action.elementKey)) continue;
          seen.add(action.elementKey);
          const item = card();
          appendText(item, 'div', 'meta', action.name || action.label || action.placeholder || action.css);
          appendText(item, 'span', 'value', validationSummary(action.validation));
        }
      }
    };
    const submitAssertion = (action) => {
      action.actionId = `${documentKey}-${++nextActionId}`;
      window.__frameworkRecorderUI.record(action);
      window.__frameworkRecorder(action).then((savedAction) => {
        window.__frameworkRecorderUI?.update(savedAction);
      }).catch((error) => console.error('Recorder could not save this assertion:', error));
    };

    window.__frameworkRecorderUI = {
      record(action) {
        const previous = actions[actions.length - 1];
        if (action.type === 'fill' && previous?.type === 'fill' && previous.elementKey === action.elementKey) {
          actions[actions.length - 1] = action;
        } else if (action.actionId !== undefined) {
          const existingIndex = actions.findIndex((item) => item.actionId === action.actionId);
          if (existingIndex >= 0) actions[existingIndex] = action;
          else actions.push(action);
        } else {
          actions.push(action);
        }
        render();
      },
      update(action) {
        if (!action) return;
        let previousIndex = -1;
        for (let index = actions.length - 1; index >= 0; index -= 1) {
          if (action.type === 'fill' && actions[index].type === 'fill' && actions[index].elementKey === action.elementKey) {
            previousIndex = index;
            break;
          }
          if (action.type !== 'fill' && actions[index].actionId === action.actionId) {
            previousIndex = index;
            break;
          }
        }
        if (previousIndex >= 0) actions[previousIndex] = action;
        render();
      },
      hydrate(snapshot) {
        actions = snapshot || [];
        render();
      },
    };
    collapse.addEventListener('click', () => {
      collapsed = !collapsed;
      panel.classList.toggle('collapsed', collapsed);
      collapse.textContent = collapsed ? '+' : '−';
      collapse.setAttribute('aria-label', collapsed ? 'Expand dashboard' : 'Collapse dashboard');
    });
    document.documentElement.append(recorderHost);
    render();
    window.__frameworkRecorderReady().then((snapshot) => {
      if (window.__frameworkRecorderUI) window.__frameworkRecorderUI.hydrate(snapshot);
    }).catch((error) => console.error('Recorder dashboard could not load previous steps:', error));
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mountRecorder, { once: true });
  } else {
    mountRecorder();
  }

  const send = (type, element, extra = {}) => {
    if (!isRecording) return;
    if (!element || !(element instanceof Element)) return;
    if (!elementKeys.has(element)) elementKeys.set(element, `${documentKey}-${++nextElementKey}`);

    const label = element.labels && element.labels.length
      ? Array.from(element.labels).map((item) => item.innerText.trim()).filter(Boolean).join(' ')
      : (element.closest('label') && element.closest('label').innerText.trim()) || '';
    const labelledBy = element.getAttribute('aria-labelledby')
      ?.split(/\s+/)
      .map((id) => document.getElementById(id)?.innerText.trim())
      .filter(Boolean)
      .join(' ');
    const name = element.getAttribute('aria-label')
      || labelledBy
      || label
      || element.getAttribute('alt')
      || element.getAttribute('title')
      || (element.matches('button, a, [role="button"], [role="link"]') ? element.innerText.trim() : '')
      || '';

    let role = element.getAttribute('role') || '';
    if (!role) {
      const tag = element.tagName.toLowerCase();
      const inputType = element instanceof HTMLInputElement ? element.type : '';
      if (tag === 'button' || (tag === 'input' && ['button', 'submit', 'reset'].includes(inputType))) role = 'button';
      else if (tag === 'a' && element.hasAttribute('href')) role = 'link';
      else if (tag === 'textarea' || (tag === 'input' && ['text', 'email', 'password', 'search', 'tel', 'url'].includes(inputType))) role = inputType === 'search' ? 'searchbox' : 'textbox';
      else if (tag === 'input' && inputType === 'number') role = 'spinbutton';
      else if (tag === 'input' && inputType === 'checkbox') role = 'checkbox';
      else if (tag === 'input' && inputType === 'radio') role = 'radio';
      else if (tag === 'select') role = element.multiple ? 'listbox' : 'combobox';
    }

    const testId = element.getAttribute('data-testid') || element.getAttribute('data-test-id') || '';
    let css = element.tagName.toLowerCase();
    if (element.id) {
      css += `#${CSS.escape(element.id)}`;
    } else {
      let current = element;
      const segments = [];
      while (current && current !== document.body) {
        let segment = current.tagName.toLowerCase();
        if (current.id) {
          segment += `#${CSS.escape(current.id)}`;
          segments.unshift(segment);
          break;
        }
        const siblings = current.parentElement
          ? Array.from(current.parentElement.children).filter((sibling) => sibling.tagName === current.tagName)
          : [];
        if (siblings.length > 1) segment += `:nth-of-type(${siblings.indexOf(current) + 1})`;
        segments.unshift(segment);
        current = current.parentElement;
      }
      css = segments.join(' > ') || css;
    }

    const validation = element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement || element instanceof HTMLSelectElement
      ? {
          type: element instanceof HTMLInputElement ? element.type : element instanceof HTMLSelectElement ? 'select' : 'textarea',
          required: element.required,
          min: element.getAttribute('min'),
          max: element.getAttribute('max'),
          minLength: element.getAttribute('minlength') === null ? null : Number(element.getAttribute('minlength')),
          maxLength: element.getAttribute('maxlength') === null ? null : Number(element.getAttribute('maxlength')),
          pattern: element.getAttribute('pattern'),
        }
      : null;
    const action = {
      type,
      role,
      name: name.trim(),
      label: label.trim(),
      placeholder: element.getAttribute('placeholder') || '',
      testId,
      css,
      elementKey: elementKeys.get(element),
      id: element.id || '',
      nameAttribute: element.getAttribute('name') || '',
      validation,
      actionId: `${documentKey}-${++nextActionId}`,
      ...extra,
    };
    window.__frameworkRecorderUI?.record(action);
    window.__frameworkRecorder(action).then((savedAction) => {
      window.__frameworkRecorderUI?.update(savedAction);
    }).catch((error) => console.error('Recorder could not save this action:', error));
  };

  const lastValues = new WeakMap();
  const inputValue = (element) => element.isContentEditable ? element.innerText : element.value;

  document.addEventListener('click', (event) => {
    if (recorderHost && event.composedPath().includes(recorderHost)) return;
    const target = event.target instanceof Element ? event.target : null;
    const clicked = target?.closest('button, a[href], input[type="submit"], input[type="button"], [role="button"], [role="link"], [onclick]') || target;
    if (clicked && !clicked.matches('input[type="checkbox"], input[type="radio"], select')) send('click', clicked);
  }, true);

  const recordInput = (element) => {
    const value = element instanceof HTMLInputElement && element.type === 'password'
      ? 'REPLACE_WITH_TEST_PASSWORD'
      : inputValue(element);
    if (lastValues.get(element) === value) return;
    lastValues.set(element, value);
    send('fill', element, { value });
  };

  document.addEventListener('input', (event) => {
    const element = event.target;
    if (!(element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement) && !element?.isContentEditable) return;
    if (element instanceof HTMLInputElement && !['text', 'search', 'email', 'password', 'tel', 'url', 'number', 'date', 'time', 'datetime-local', 'month', 'week'].includes(element.type)) return;
    recordInput(element);
  }, true);

  document.addEventListener('change', (event) => {
    const element = event.target;
    if (element instanceof HTMLSelectElement) {
      send('select', element, { value: element.value });
    } else if (element instanceof HTMLInputElement && element.type === 'checkbox') {
      send(element.checked ? 'check' : 'uncheck', element);
    } else if (element instanceof HTMLInputElement && element.type === 'radio' && element.checked) {
      send('check', element);
    } else if (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement) {
      recordInput(element);
    }
  }, true);

  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter') return;
    const element = event.target;
    if (element instanceof HTMLInputElement && !['button', 'submit', 'checkbox', 'radio'].includes(element.type)) {
      send('press', element, { value: 'Enter' });
    } else if (element instanceof HTMLTextAreaElement) {
      send('press', element, { value: 'Enter' });
    }
  }, true);

  let scrollTimer;
  window.addEventListener('scroll', () => {
    if (!isRecording) return;
    clearTimeout(scrollTimer);
    scrollTimer = setTimeout(() => {
      if (!isRecording) return;
      const action = { type: 'scroll', x: window.scrollX, y: window.scrollY, actionId: `${documentKey}-${++nextActionId}` };
      window.__frameworkRecorderUI?.record(action);
      window.__frameworkRecorder(action).then((savedAction) => {
        window.__frameworkRecorderUI?.update(savedAction);
      }).catch((error) => console.error('Recorder could not save this scroll:', error));
    }, 500);
  }, { passive: true });

}

async function main() {
  const browser = await chromium.launch({ channel: 'chrome', headless: false });
  const context = await browser.newContext();
  const page = await context.newPage();

  const usedVariableNames = new Set();
  let nextRecordingId = 0;
  let recordingEnabled = true;
  let hardStopped = false;
  let outputWritten = false;
  const saveRecording = async () => {
    if (outputWritten) return outputPath;
    const includedCount = await writeRecording(steps, startUrl, outputPath);
    outputWritten = true;
    console.log(`\nSaved ${includedCount} included actions to ${outputPath}`);
    return outputPath;
  };
  await page.exposeBinding('__frameworkRecorder', (_source, action) => {
    if (!recordingEnabled || hardStopped) return null;
    const previous = steps[steps.length - 1];
    const replacesCurrentFill = action.type === 'fill'
      && previous?.type === 'fill'
      && previous.elementKey === action.elementKey;
    const savedAction = { ...action };
    if (!replacesCurrentFill) savedAction.include = true;
    if (['fill', 'select'].includes(savedAction.type)) {
      savedAction.variableName = replacesCurrentFill
        ? previous.variableName
        : createVariableName(savedAction, usedVariableNames);
    }
    savedAction.recordingId = replacesCurrentFill
      ? previous.recordingId
      : ++nextRecordingId;
    if (savedAction.type === 'assert-visible') savedAction.locator = locatorFor(savedAction);
    else if (savedAction.type !== 'assert-text' && savedAction.type !== 'scroll') savedAction.locator = locatorFor(savedAction);
    if (replacesCurrentFill) {
      steps[steps.length - 1] = savedAction;
    } else {
      steps.push(savedAction);
    }
    if (savedAction.type === 'scroll') {
      console.log(`Recorded scroll to (${savedAction.x}, ${savedAction.y})`);
    } else if (!replacesCurrentFill) {
      console.log(`Recorded ${savedAction.type}: ${savedAction.locator || savedAction.value}`);
    }
    return savedAction;
  });
  await page.exposeBinding('__frameworkRecorderRemove', (_source, recordingId) => {
    const index = steps.findIndex((action) => action.recordingId === recordingId);
    if (index < 0) return false;
    steps.splice(index, 1);
    console.log(`Removed recorded step ${recordingId}`);
    return true;
  });
  await page.exposeBinding('__frameworkRecorderInclude', (_source, recordingId, include) => {
    const action = steps.find((item) => item.recordingId === recordingId);
    if (!action) return null;
    action.include = include;
    return { ...action };
  });
  await page.exposeBinding('__frameworkRecorderEdit', (_source, recordingId, patch) => {
    const action = steps.find((item) => item.recordingId === recordingId);
    if (!action) return null;
    Object.assign(action, patch);
    if (action.locatorOverride) action.locator = locatorFor(action);
    console.log(`Edited recorded step ${recordingId}`);
    return { ...action };
  });
  await page.exposeBinding('__frameworkRecorderExport', () => {
    const selectedSteps = steps.filter((action) => action.include !== false);
    if (selectedSteps.length === 0) throw new Error('Select at least one step to export.');
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    return {
      code: generateTest(selectedSteps, startUrl),
      filename: `recorded-selected-${timestamp}.spec.ts`,
    };
  });
  await page.exposeBinding('__frameworkRecorderState', (_source, active) => {
    if (hardStopped) return false;
    recordingEnabled = active === true;
    console.log(recordingEnabled ? 'Recording resumed' : 'Recording paused');
    return recordingEnabled;
  });
  await page.exposeBinding('__frameworkRecorderHardStop', async () => {
    if (hardStopped) return { path: outputPath };
    hardStopped = true;
    recordingEnabled = false;
    const savedPath = await saveRecording();
    await page.close();
    return { path: savedPath };
  });
  await page.exposeBinding('__frameworkRecorderReady', () => steps);
  await page.addInitScript(recorderInitScript);

  console.log(`Recording ${startUrl}`);
  console.log('Interact with the page in the opened Chrome window. Close the window to save the recording.');
  await page.goto(startUrl);

  await new Promise((resolve) => page.once('close', resolve));
  await browser.close();
  await saveRecording();
}

module.exports = { createVariableName, formatAction, generateTest, locatorFor, recorderInitScript, writeRecording };

if (require.main === module) {
  main().catch((error) => {
    console.error('The recorder could not complete:', error);
    process.exitCode = 1;
  });
}
