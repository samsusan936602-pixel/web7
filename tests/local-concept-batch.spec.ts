import { expect, test, type Page } from "playwright/test";

async function dismissCookies(page: Page) {
  const reject = page.getByRole("button", { name: "Reject nonessential cookies" });
  if (await reject.isVisible()) await reject.click();
}

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await dismissCookies(page);
});

test("completed concept batches report truthful category counts and load their images", async ({ page }) => {
  const shop = page.locator("#shop");

  await page.getByRole("button", { name: "Fountain Pens", exact: true }).click();
  await expect(shop.getByRole("status")).toHaveText("21 products");
  await expect(shop.locator(".product-card")).toHaveCount(21);

  await page.getByRole("button", { name: "Inks", exact: true }).click();
  await expect(shop.getByRole("status")).toHaveText("20 products");
  await expect(shop.locator(".product-card")).toHaveCount(20);
  await expect(shop.locator('[data-catalog-status="local-concept"]')).toHaveCount(20);
  const images = shop.locator(".product-media img");
  for (let index = 0; index < await images.count(); index += 1) {
    await images.nth(index).scrollIntoViewIfNeeded();
  }
  await expect.poll(() => images.evaluateAll((nodes) => nodes.filter((node) => (node as HTMLImageElement).naturalWidth > 0).length)).toBe(20);

  await page.getByRole("button", { name: "Ballpoint & Rollerball Pens", exact: true }).click();
  await expect(shop.getByRole("status")).toHaveText("20 products");
  await expect(shop.locator(".product-card")).toHaveCount(20);

  await page.getByRole("button", { name: "Paper", exact: true }).click();
  await expect(shop.getByRole("status")).toHaveText("20 products");
  await expect(shop.locator(".product-card")).toHaveCount(20);
  const paperImages = shop.locator(".product-media img");
  for (let index = 0; index < await paperImages.count(); index += 1) {
    await paperImages.nth(index).scrollIntoViewIfNeeded();
  }
  await expect.poll(() => paperImages.evaluateAll((nodes) => nodes.filter((node) => (node as HTMLImageElement).naturalWidth > 0).length)).toBe(20);
  await shop.scrollIntoViewIfNeeded();
  await page.screenshot({ path: "output/playwright/local-concept-batch/desktop-paper.png", fullPage: true });
});

test("a licensed concept PDP exposes variants, attribution, and preview bag language", async ({ page }) => {
  await page.goto("/products/koi-lacquer-fountain-pen");

  await expect(page.getByRole("heading", { name: "Koi Lacquer Fountain Pen" })).toBeVisible();
  await expect(page.getByText("Local concept preview", { exact: true })).toBeVisible();
  await expect(page.getByRole("radio", { name: "Fine", exact: true })).toBeVisible();
  await expect(page.getByRole("radio", { name: "Medium", exact: true })).toBeVisible();
  await page.getByRole("radio", { name: "Medium", exact: true }).click();
  await expect(page).toHaveURL(/variant=/);

  const credit = page.locator(".product-image-credit");
  await expect(credit).toContainText("Baogao1616");
  await expect(credit.getByRole("link", { name: "Source image" })).toHaveAttribute("href", "https://commons.wikimedia.org/wiki/File:Fountain_pen_body.jpg");
  await expect(credit.getByRole("link", { name: "CC BY-SA 4.0" })).toHaveAttribute("href", "https://creativecommons.org/licenses/by-sa/4.0/");

  await page.getByRole("button", { name: "Add Medium to preview bag" }).click();
  await expect(page.getByRole("dialog", { name: "Shopping bag" })).toContainText("Preview checkout unavailable");
  await page.screenshot({ path: "output/playwright/local-concept-batch/desktop-pdp-bag.png", fullPage: true });
});

test("concept cards and the PDP remain within a mobile viewport", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await dismissCookies(page);
  await page.getByRole("button", { name: "Inks", exact: true }).click();
  await expect(page.locator("#shop .product-card")).toHaveCount(20);
  let width = await page.evaluate(() => [document.documentElement.clientWidth, document.documentElement.scrollWidth]);
  expect(width[1]).toBeLessThanOrEqual(width[0]);

  await page.goto("/products/clear-pitcher-ink");
  await expect(page.getByRole("radio", { name: "30 ml", exact: true })).toBeVisible();
  await expect(page.getByRole("radio", { name: "50 ml", exact: true })).toBeVisible();
  width = await page.evaluate(() => [document.documentElement.clientWidth, document.documentElement.scrollWidth]);
  expect(width[1]).toBeLessThanOrEqual(width[0]);
  await page.screenshot({ path: "output/playwright/local-concept-batch/mobile-ink-pdp.png", fullPage: true });

  await page.goto("/");
  await dismissCookies(page);
  await page.getByRole("button", { name: "Ballpoint & Rollerball Pens", exact: true }).click();
  await expect(page.locator("#shop .product-card")).toHaveCount(20);
  width = await page.evaluate(() => [document.documentElement.clientWidth, document.documentElement.scrollWidth]);
  expect(width[1]).toBeLessThanOrEqual(width[0]);

  await page.goto("/products/amber-reed-rollerball");
  await expect(page.getByRole("radio", { name: "0.5 mm", exact: true })).toBeVisible();
  await expect(page.getByRole("radio", { name: "0.7 mm", exact: true })).toBeVisible();
  width = await page.evaluate(() => [document.documentElement.clientWidth, document.documentElement.scrollWidth]);
  expect(width[1]).toBeLessThanOrEqual(width[0]);
  await page.screenshot({ path: "output/playwright/local-concept-batch/mobile-rollerball-pdp.png", fullPage: true });
});

test("a paper concept exposes meaningful format variants and Met attribution", async ({ page }) => {
  await page.goto("/products/marbled-color-paper");

  await expect(page.getByRole("heading", { name: "Marbled Color Paper" })).toBeVisible();
  await expect(page.getByRole("radio", { name: "A5", exact: true })).toBeVisible();
  await expect(page.getByRole("radio", { name: "B6", exact: true })).toBeVisible();
  await page.getByRole("radio", { name: "B6", exact: true }).click();
  await expect(page).toHaveURL(/variant=/);

  const credit = page.locator(".product-image-credit");
  await expect(credit).toContainText("The Metropolitan Museum of Art");
  await expect(credit.getByRole("link", { name: "Source image" })).toHaveAttribute("href", "https://www.metmuseum.org/art/collection/search/892571");
  await expect(credit.getByRole("link", { name: "CC0 1.0" })).toHaveAttribute("href", "https://creativecommons.org/publicdomain/zero/1.0/");

  await page.getByRole("button", { name: "Add B6 to preview bag" }).click();
  await expect(page.getByRole("dialog", { name: "Shopping bag" })).toContainText("Marbled Color Paper");
  await expect(page.getByRole("dialog", { name: "Shopping bag" })).toContainText("B6");
  await page.screenshot({ path: "output/playwright/local-concept-batch/desktop-paper-pdp.png", fullPage: true });
});
