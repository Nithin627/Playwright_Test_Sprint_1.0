import { expect, Page } from '@playwright/test';

export class AppAssertions {
  static async expectTitle(page: Page, pattern: RegExp): Promise<void> {
    await expect(page).toHaveTitle(pattern);
  }

  static async expectTextVisible(page: Page, text: string): Promise<void> {
    await expect(page.getByText(text, { exact: false })).toBeVisible();
  }
}
