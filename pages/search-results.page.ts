import { expect, Locator, Page } from '@playwright/test';

export class SearchResultsPage {
  readonly page: Page;
  readonly pageHeader: Locator;
  readonly zeroResultsMessage: Locator;
  readonly productCards: Locator;

  constructor(page: Page) {
    this.page = page;
    this.pageHeader = page.locator('h1');
    this.zeroResultsMessage = page.getByText(/0 results have been found\./i);
    this.productCards = page.locator('.product-container');
  }

  async expectSearchResultsPageLoaded(): Promise<void> {
    await expect(this.page).toHaveURL(/\/search\?/i);
    await expect(this.pageHeader).toBeVisible();
  }

  async expectZeroResults(): Promise<void> {
    await this.expectSearchResultsPageLoaded();
    await expect(this.zeroResultsMessage).toBeVisible();
  }

  async expectResultsAreVisible(): Promise<void> {
    await this.expectSearchResultsPageLoaded();
    await expect(this.productCards.first()).toBeVisible();
  }
}
