import { test } from '@playwright/test';

test('recorded browser journey', async ({ page }) => {
  await page.goto("https://automationpractice.techwithjatin.com/");
  await page.getByPlaceholder("Search", { exact: true }).click();
  await page.getByPlaceholder("Search", { exact: true }).click();
  await page.evaluate(({ x, y }) => window.scrollTo(x, y), {"x":0,"y":800});
  await page.getByRole("link", { name: "Add to cart", exact: true }).click();
  await page.getByRole("link", { name: "Proceed to checkout", exact: true }).click();
  await page.evaluate(({ x, y }) => window.scrollTo(x, y), {"x":0,"y":500});
  await page.getByRole("link", { name: "Proceed to checkout", exact: true }).click();
  await page.evaluate(({ x, y }) => window.scrollTo(x, y), {"x":0,"y":500});
  await page.evaluate(({ x, y }) => window.scrollTo(x, y), {"x":0,"y":0});
  await page.evaluate(({ x, y }) => window.scrollTo(x, y), {"x":0,"y":300});
  await page.locator("ul#order_step > li:nth-of-type(3) > span").click();
  await page.evaluate(({ x, y }) => window.scrollTo(x, y), {"x":0,"y":0});
  await page.getByPlaceholder("Search", { exact: true }).click();
  await page.getByRole("link", { name: "Check out", exact: true }).click();
  await page.evaluate(({ x, y }) => window.scrollTo(x, y), {"x":0,"y":500});
  await page.getByRole("link", { name: "Proceed to checkout", exact: true }).click();
});
