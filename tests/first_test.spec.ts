import { test, expect } from '@playwright/test';

test.describe('first test case', () => {
    
  test('first test', async ({ page }) => {
    await page.goto('https://www.google.com/');
    await expect(page).toHaveTitle(/Google/i);
    await expect(page.locator('textarea[name="q"]')).toBeVisible();
  });
  
  test('practice automation test', async ({ page }) => {
        await page.goto('https://automationpractice.techwithjatin.com/');
        await expect(page).toHaveTitle(/Automation Practice/i);
        await expect(page.locator('input[name="search_query"]')).toBeVisible();
    });
});