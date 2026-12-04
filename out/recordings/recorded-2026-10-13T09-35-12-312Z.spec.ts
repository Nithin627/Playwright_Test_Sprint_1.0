import { test } from '@playwright/test';

test('recorded browser journey', async ({ page }) => {
  await page.goto("https://automationpractice.techwithjatin.com/");
  await page.evaluate(({ x, y }) => window.scrollTo(x, y), {"x":0,"y":0});
  await page.getByPlaceholder("Search", { exact: true }).click();
  await page.getByPlaceholder("Search", { exact: true }).click();
  await page.evaluate(({ x, y }) => window.scrollTo(x, y), {"x":0,"y":100});
  await page.evaluate(({ x, y }) => window.scrollTo(x, y), {"x":0,"y":100});
  await page.evaluate(({ x, y }) => window.scrollTo(x, y), {"x":0,"y":100});
  await page.evaluate(({ x, y }) => window.scrollTo(x, y), {"x":0,"y":100});
  await page.evaluate(({ x, y }) => window.scrollTo(x, y), {"x":0,"y":0});
  await page.evaluate(({ x, y }) => window.scrollTo(x, y), {"x":0,"y":200});
  await page.evaluate(({ x, y }) => window.scrollTo(x, y), {"x":0,"y":300});
  await page.evaluate(({ x, y }) => window.scrollTo(x, y), {"x":0,"y":200});
  await page.evaluate(({ x, y }) => window.scrollTo(x, y), {"x":0,"y":200});
});
