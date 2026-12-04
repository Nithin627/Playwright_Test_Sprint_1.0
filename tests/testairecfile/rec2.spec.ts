import { test } from '@playwright/test';

test('recorded browser journey', async ({ page }) => {
  await page.goto("https://automationpractice.techwithjatin.com/");
  await page.evaluate(({ x, y }) => window.scrollTo(x, y), {"x":0,"y":1000});
  await page.getByRole("link", { name: "Add to cart", exact: true }).click();
  await page.getByRole("link", { name: "Proceed to checkout", exact: true }).click();
  await page.evaluate(({ x, y }) => window.scrollTo(x, y), {"x":0,"y":300});
  await page.getByRole("link", { name: "Proceed to checkout", exact: true }).click();
});
