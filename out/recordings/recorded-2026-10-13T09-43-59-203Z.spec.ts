import { test } from '@playwright/test';

test('recorded browser journey', async ({ page }) => {
  await page.goto("https://automationpractice.techwithjatin.com/");
  await page.getByPlaceholder("Search", { exact: true }).click();
  const search = "women";
  await page.getByPlaceholder("Search", { exact: true }).fill(search);
  await page.locator("form#searchbox > button").click();
  await page.evaluate(({ x, y }) => window.scrollTo(x, y), {"x":0,"y":0});
});
