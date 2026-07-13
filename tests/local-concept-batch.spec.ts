import { expect, test, type Locator, type Page } from "playwright/test";

async function dismissCookies(page: Page) {
  const reject = page.getByRole("button", { name: "Reject nonessential cookies" });
  if (await reject.isVisible()) await reject.click();
}

async function expectImagesLoaded(images: Locator) {
  const count = await images.count();
  for (let index = 0; index < count; index += 1) {
    await images.nth(index).scrollIntoViewIfNeeded();
  }
  await expect.poll(() => images.evaluateAll((nodes) => nodes.filter((node) => {
    const image = node as HTMLImageElement;
    return image.complete && image.naturalWidth > 0;
  }).length)).toBe(count);
}

async function expectMobilePdp(page: Page, handle: string, option: string, screenshot: string) {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/products/${handle}`);
  await expect(page.getByRole("radio", { name: option, exact: true })).toBeVisible();
  const image = page.getByTestId("product-gallery-main").locator("img");
  await image.scrollIntoViewIfNeeded();
  await expect.poll(() => image.evaluate((node) => (node as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  const width = await page.evaluate(() => [document.documentElement.clientWidth, document.documentElement.scrollWidth]);
  expect(width[1]).toBeLessThanOrEqual(width[0]);
  await page.screenshot({ path: `output/playwright/local-concept-batch/${screenshot}`, fullPage: true });
}

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await dismissCookies(page);
});

test("completed concept batches report truthful category counts and load their images", async ({ page }) => {
  test.setTimeout(90_000);
  const shop = page.locator("#shop");

  await page.getByRole("button", { name: "Fountain Pens", exact: true }).click();
  await expect(shop.getByRole("status")).toHaveText("21 products");
  await expect(shop.locator(".product-card")).toHaveCount(21);

  await page.getByRole("button", { name: "Inks", exact: true }).click();
  await expect(shop.getByRole("status")).toHaveText("20 products");
  await expect(shop.locator(".product-card")).toHaveCount(20);
  await expect(shop.locator('[data-catalog-status="local-concept"]')).toHaveCount(20);
  const images = shop.locator(".product-media img");
  await expectImagesLoaded(images);

  await page.getByRole("button", { name: "Ballpoint & Rollerball Pens", exact: true }).click();
  await expect(shop.getByRole("status")).toHaveText("20 products");
  await expect(shop.locator(".product-card")).toHaveCount(20);

  await page.getByRole("button", { name: "Paper", exact: true }).click();
  await expect(shop.getByRole("status")).toHaveText("20 products");
  await expect(shop.locator(".product-card")).toHaveCount(20);
  const paperImages = shop.locator(".product-media img");
  await expectImagesLoaded(paperImages);

  await page.getByRole("button", { name: "Desk Accessories", exact: true }).click();
  await expect(shop.getByRole("status")).toHaveText("20 products");
  await expect(shop.locator(".product-card")).toHaveCount(20);
  await expectImagesLoaded(shop.locator(".product-media img"));

  await page.getByRole("button", { name: "Leather Accessories", exact: true }).click();
  await expect(shop.getByRole("status")).toHaveText("20 products");
  await expect(shop.locator(".product-card")).toHaveCount(20);
  await expectImagesLoaded(shop.locator(".product-media img"));
  await shop.scrollIntoViewIfNeeded();
  await page.screenshot({ path: "output/playwright/local-concept-batch/desktop-leather.png", fullPage: true });

  await page.getByRole("button", { name: "Refills & Converters", exact: true }).click();
  await expect(shop.getByRole("status")).toHaveText("20 products");
  await expect(shop.locator(".product-card")).toHaveCount(20);
  await expectImagesLoaded(shop.locator(".product-media img"));

  await page.getByRole("button", { name: "Gift Sets", exact: true }).click();
  await expect(shop.getByRole("status")).toHaveText("20 products");
  await expect(shop.locator(".product-card")).toHaveCount(20);
  await expectImagesLoaded(shop.locator(".product-media img"));
  await page.screenshot({ path: "output/playwright/local-concept-batch/desktop-gift-sets.png", fullPage: true });
});

test("refill and gift concepts expose truthful options, attribution, and preview bag behavior", async ({ page }) => {
  await page.goto("/products/spring-mechanism-converter");
  const refillImage = page.getByTestId("product-gallery-main").locator("img");
  await refillImage.scrollIntoViewIfNeeded();
  await expect.poll(() => refillImage.evaluate((image) => (image as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  await expect(page.getByRole("radio", { name: "Short", exact: true })).toBeVisible();
  await expect(page.getByRole("radio", { name: "Long", exact: true })).toBeVisible();
  await page.getByRole("radio", { name: "Long", exact: true }).click();
  await expect(page).toHaveURL(/variant=/);
  await expect(page.locator(".product-image-credit")).toContainText("Alutal");
  await expect(page.locator(".product-image-credit").getByRole("link", { name: "CC BY-SA 4.0" })).toHaveAttribute("href", "https://creativecommons.org/licenses/by-sa/4.0/");
  await page.getByRole("button", { name: "Add Long to preview bag" }).click();
  await expect(page.getByRole("dialog", { name: "Shopping bag" })).toContainText("Spring Mechanism Converter");
  await expect(page.getByRole("dialog", { name: "Shopping bag" })).toContainText("Preview checkout unavailable");
  await page.screenshot({ path: "output/playwright/local-concept-batch/desktop-refill-pdp.png", fullPage: true });

  await page.keyboard.press("Escape");
  await page.goto("/products/gilded-studio-gift-set");
  await expect(page.getByRole("radio", { name: "Classic", exact: true })).toBeVisible();
  await expect(page.getByRole("radio", { name: "Deluxe", exact: true })).toBeVisible();
  await page.getByRole("radio", { name: "Deluxe", exact: true }).click();
  await expect(page).toHaveURL(/variant=/);
  await expect(page.getByText("Local concept preview; contents, packaging, and availability are not finalized.")).toBeVisible();
  await page.getByRole("button", { name: "Add Deluxe to preview bag" }).click();
  await expect(page.getByRole("dialog", { name: "Shopping bag" })).toContainText("Gilded Studio Gift Set");
  await expect(page.getByRole("dialog", { name: "Shopping bag" })).toContainText("Deluxe");
  await page.screenshot({ path: "output/playwright/local-concept-batch/desktop-gift-pdp.png", fullPage: true });
});

test("final refill PDP fits a mobile viewport", async ({ page }) => {
  await expectMobilePdp(page, "spring-mechanism-converter", "Short", "mobile-refill-pdp.png");
});

test("final gift PDP fits a mobile viewport", async ({ page }) => {
  await expectMobilePdp(page, "gilded-studio-gift-set", "Classic", "mobile-gift-pdp.png");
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

  await page.goto("/products/millefiori-orbit-paperweight");
  const deskImage = page.getByTestId("product-gallery-main").locator("img");
  await deskImage.scrollIntoViewIfNeeded();
  await expect.poll(() => deskImage.evaluate((image) => (image as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  await expect(page.getByRole("radio", { name: "Warm tone", exact: true })).toBeVisible();
  await expect(page.getByRole("radio", { name: "Cool tone", exact: true })).toBeVisible();
  width = await page.evaluate(() => [document.documentElement.clientWidth, document.documentElement.scrollWidth]);
  expect(width[1]).toBeLessThanOrEqual(width[0]);
  await page.screenshot({ path: "output/playwright/local-concept-batch/mobile-desk-pdp.png", fullPage: true });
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

test("a leather-accessory concept exposes size variants and truthful preview language", async ({ page }) => {
  await page.goto("/products/russet-stitch-bag");

  await expect(page.getByRole("heading", { name: "Russet Stitch Bag" })).toBeVisible();
  await expect(page.getByRole("radio", { name: "Compact", exact: true })).toBeVisible();
  await expect(page.getByRole("radio", { name: "Standard", exact: true })).toBeVisible();
  await page.getByRole("radio", { name: "Standard", exact: true }).click();
  await expect(page).toHaveURL(/variant=/);
  await expect(page.getByText("Local concept preview; materials, construction, dimensions, and capacity are not finalized.")).toBeVisible();

  const credit = page.locator(".product-image-credit");
  await expect(credit).toContainText("The Metropolitan Museum of Art");
  await expect(credit.getByRole("link", { name: "Source image" })).toHaveAttribute("href", "https://www.metmuseum.org/art/collection/search/156837");
  await page.getByRole("button", { name: "Add Standard to preview bag" }).click();
  await expect(page.getByRole("dialog", { name: "Shopping bag" })).toContainText("Russet Stitch Bag");
  await expect(page.getByRole("dialog", { name: "Shopping bag" })).toContainText("Preview checkout unavailable");
  await page.screenshot({ path: "output/playwright/local-concept-batch/desktop-leather-pdp.png", fullPage: true });
});
