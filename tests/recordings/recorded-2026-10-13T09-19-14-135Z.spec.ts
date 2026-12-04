import { test } from '@playwright/test';

test('recorded browser journey', async ({ page }) => {
  await page.goto("https://automationpractice.techwithjatin.com/");
  await page.evaluate(({ x, y }) => window.scrollTo(x, y), {"x":0,"y":500});
});
