import { test } from '@playwright/test';
import { HomePage } from '../pages/home.page';
import { AppAssertions } from '../utils/assertions';

test.describe('Framework Smoke', () => {
  test('base page object and assertions work for the application home page', async ({ page }) => {
    const homePage = new HomePage(page);

    await homePage.open();
    await AppAssertions.expectTitle(page, /Automation Practice/i);
    await homePage.expectSearchVisible();
  });
});
