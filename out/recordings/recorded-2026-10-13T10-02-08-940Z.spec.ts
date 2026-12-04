import { test } from '@playwright/test';

test('recorded browser journey', async ({ page }) => {
  await page.goto("https://automationpractice.techwithjatin.com/");
  await page.locator("header#header > div:nth-of-type(3) > div > div").click();
  await page.getByPlaceholder("Search", { exact: true }).click();
  await page.getByPlaceholder("Search", { exact: true }).click();
  await page.getByPlaceholder("Search", { exact: true }).click();
  await page.getByRole("link", { name: "Automation Practice", exact: true }).click();
  await page.evaluate(({ x, y }) => window.scrollTo(x, y), {"x":0,"y":400});
  await page.evaluate(({ x, y }) => window.scrollTo(x, y), {"x":0,"y":700});
  await page.evaluate(({ x, y }) => window.scrollTo(x, y), {"x":0,"y":100});
  await page.evaluate(({ x, y }) => window.scrollTo(x, y), {"x":0,"y":400});
});
