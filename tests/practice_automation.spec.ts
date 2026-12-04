import {test,expect} from '@playwright/test';

test.describe('practice automation', () => { 

    test('practice automation test', async ({ page }) => {
        await page.goto('https://automationpractice.techwithjatin.com/');
        await expect(page).toHaveTitle(/Automation Practice/i);
        await expect(page.locator('input[name="search_query"]')).toBeVisible();
    });

}

);