import { test,expect} from '@playwright/test';


test('Demo test', async ({ page }) => {
  // Navigate to the home page
  await page.goto('https://automationpractice.techwithjatin.com/');

  let page_title: string = await page.title();
  console.log("Page title: " + page_title);

  await expect(page).toHaveTitle("Automation Practice");

});