import { test } from '@playwright/test';
import { HomePage } from '../pages/home.page';
import { SearchResultsPage } from '../pages/search-results.page';

test.describe('Search form validation and submission behavior', () => {
  test('TC-SEARCH-01 - Blank search submission is accepted without validation blocking', async ({ page }) => {
    const homePage = new HomePage(page);
    const resultsPage = new SearchResultsPage(page);

    await homePage.open();
    await homePage.expectSearchVisible();
    await homePage.clearSearchQuery();
    await homePage.submitSearch();

    await resultsPage.expectZeroResults(); 
  });

  test('TC-SEARCH-03 - Numeric search input is accepted as text and submitted', async ({ page }) => {
    const homePage = new HomePage(page);
    const resultsPage = new SearchResultsPage(page);

    await homePage.open();
    await homePage.search('12345');

    await resultsPage.expectSearchResultsPageLoaded();
    await resultsPage.expectZeroResults();
  });

  test('TC-SEARCH-04 - Special-character-only search input is accepted without format validation', async ({ page }) => {
    const homePage = new HomePage(page);
    const resultsPage = new SearchResultsPage(page);

    await homePage.open();
    await homePage.search('@#$%');

    await resultsPage.expectSearchResultsPageLoaded();
    await resultsPage.expectZeroResults();
  });

  test('TC-SEARCH-08 - Normal product search request submits successfully', async ({ page }) => {
    const homePage = new HomePage(page);
    const resultsPage = new SearchResultsPage(page);

    await homePage.open();
    await homePage.search('blouse');

    await resultsPage.expectResultsAreVisible();
  });
});
