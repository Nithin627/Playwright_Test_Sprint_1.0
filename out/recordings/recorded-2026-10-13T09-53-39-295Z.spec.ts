import { test } from '@playwright/test';

test('recorded browser journey', async ({ page }) => {
  await page.goto("https://automationpractice.techwithjatin.com/");
  await page.getByRole("link", { name: "Add to cart", exact: true }).click();
  await page.getByRole("link", { name: "Proceed to checkout", exact: true }).click();
  await page.getByRole("link", { name: "Proceed to checkout", exact: true }).click();
});
