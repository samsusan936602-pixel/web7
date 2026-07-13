import { expect, test, type Page } from "playwright/test";

const emptyCategories = [
  "Inks",
  "Ballpoint & Rollerball Pens",
  "Paper",
  "Desk Accessories",
  "Leather Accessories",
  "Refills & Converters",
  "Gift Sets",
] as const;

async function dismissCookies(page: Page) {
  const reject = page.getByRole("button", { name: "Reject nonessential cookies" });
  if (await reject.isVisible()) await reject.click();
}

test("rejected concept batches are quarantined from truthful category counts", async ({ page }) => {
  await page.goto("/");
  await dismissCookies(page);
  const shop = page.locator("#shop");

  await page.getByRole("button", { name: "Fountain Pens", exact: true }).click();
  await expect(shop.getByRole("status")).toHaveText("1 product");
  await expect(shop.locator(".product-card")).toHaveCount(1);
  await expect(shop.locator('[data-catalog-status="local-concept"]')).toHaveCount(0);

  for (const category of emptyCategories) {
    await page.getByRole("button", { name: category, exact: true }).click();
    await expect(shop.getByRole("status")).toHaveText("0 products");
    await expect(shop.locator(".product-card")).toHaveCount(0);
    await expect(shop.getByText("No preview products are listed in this category yet.")).toBeVisible();
  }
});
