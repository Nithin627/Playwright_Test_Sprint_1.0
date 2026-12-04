import { expect, Locator, Page } from '@playwright/test';
import { BasePage } from './base.page';

export class HomePage extends BasePage {
  readonly searchInput: Locator;
  readonly searchButton: Locator;

  constructor(page: Page) {
    super(page);
    this.searchInput = page.locator('#search_query_top');
    this.searchButton = page.locator('button[name="submit_search"]');
  }

  async open(): Promise<void> {
    await super.open('https://automationpractice.techwithjatin.com/');
  }

  async enterSearchQuery(value: string): Promise<void> {
    await this.searchInput.fill(value);
  }

  async clearSearchQuery(): Promise<void> {
    await this.searchInput.fill('');
  }

  async submitSearch(): Promise<void> {
    await this.searchButton.click();
  }

  async search(query: string): Promise<void> {
    await this.enterSearchQuery(query);
    await this.submitSearch();
  }

  async expectSearchVisible(): Promise<void> {
    await expect(this.searchInput).toBeVisible();
    await expect(this.searchButton).toBeVisible();
  }
}
