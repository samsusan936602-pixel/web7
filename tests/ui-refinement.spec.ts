import { expect, test, type Page } from "playwright/test";

async function openDeskWriting(page: Page) {
  await page.goto("/");
  const rejectCookies = page.getByRole("button", { name: "Reject nonessential cookies" });
  if (await rejectCookies.isVisible()) await rejectCookies.click();
  await page.getByRole("button", { name: "Desk Writing", exact: true }).click();
  return page.locator("#shop .product-grid");
}

for (const viewport of [
  { name: "desktop", width: 1440, height: 1000 },
  { name: "laptop", width: 1024, height: 768 },
]) {
  test(`the real single product is a featured two-region composition at ${viewport.name}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    const grid = await openDeskWriting(page);
    await expect(grid).toHaveAttribute("data-product-count", "1");

    const card = grid.locator(".product-card");
    const [gridBox, cardBox, mediaBox, titleBox, optionsBox, addBox] = await Promise.all([
      grid.boundingBox(),
      card.boundingBox(),
      card.locator(".product-media").boundingBox(),
      card.locator(".product-title-row").boundingBox(),
      card.locator(".product-options").boundingBox(),
      card.locator(".add-button").boundingBox(),
    ]);
    expect(gridBox).not.toBeNull();
    expect(cardBox).not.toBeNull();
    expect(mediaBox).not.toBeNull();
    expect(titleBox).not.toBeNull();
    expect(optionsBox).not.toBeNull();
    expect(addBox).not.toBeNull();
    expect(cardBox!.width / gridBox!.width).toBeGreaterThan(0.95);
    expect(mediaBox!.width / cardBox!.width).toBeGreaterThan(0.45);
    expect(titleBox!.x).toBeGreaterThan(mediaBox!.x + mediaBox!.width);
    expect(addBox!.x).toBeGreaterThan(mediaBox!.x + mediaBox!.width);
    expect(optionsBox!.height).toBeLessThanOrEqual(80);

    await expect(card.locator(".product-media")).toHaveAttribute("href", /limited-edition-the-carousel/);
    await expect(card.locator(".product-title-link")).toHaveAttribute("href", /limited-edition-the-carousel/);
    await expect(card.locator(".product-media .add-button")).toHaveCount(0);
    await expect(card.locator(".product-title-link .add-button")).toHaveCount(0);
    await expect(card).toContainText("Medium (1.0 mm)");
    await card.screenshot({ path: `output/playwright/ui-task1/${viewport.name}-featured-product.png` });
  });
}

test("the featured product becomes one readable unclipped column at 390px", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const grid = await openDeskWriting(page);
  const card = grid.locator(".product-card");
  const [cardBox, mediaBox, titleBox, addBox] = await Promise.all([
    card.boundingBox(),
    card.locator(".product-media").boundingBox(),
    card.locator(".product-title-row").boundingBox(),
    card.locator(".add-button").boundingBox(),
  ]);
  expect(cardBox).not.toBeNull();
  expect(mediaBox).not.toBeNull();
  expect(titleBox).not.toBeNull();
  expect(addBox).not.toBeNull();
  expect(titleBox!.y).toBeGreaterThanOrEqual(mediaBox!.y + mediaBox!.height);
  expect(addBox!.x).toBeGreaterThanOrEqual(cardBox!.x);
  expect(addBox!.x + addBox!.width).toBeLessThanOrEqual(cardBox!.x + cardBox!.width);
  const documentWidth = await page.evaluate(() => ({ client: document.documentElement.clientWidth, scroll: document.documentElement.scrollWidth }));
  expect(documentWidth.scroll).toBeLessThanOrEqual(documentWidth.client);
  await expect(card.locator(".add-button")).toBeVisible();
  await card.screenshot({ path: "output/playwright/ui-task1/mobile-featured-product.png" });
});

for (const viewport of [
  { name: "desktop", width: 1440, height: 1000 },
  { name: "laptop", width: 1024, height: 768 },
  { name: "tablet", width: 768, height: 1024 },
  { name: "mobile", width: 390, height: 844 },
]) {
  test(`newsletter and editorial preview are truthful and typography-led at ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto("/");
    const newsletter = page.locator(".newsletter-section");
    const editorial = page.locator("#kits");

    await expect(newsletter.getByRole("heading", { name: "Send yourself a better inbox." })).toBeVisible();
    await expect(newsletter.getByText("The midnight list is not open yet.", { exact: true })).toBeVisible();
    await expect(newsletter.getByText("Signup is unavailable in this local preview.", { exact: true })).toBeVisible();
    await expect(newsletter.locator("input, form, button, [type='submit']")).toHaveCount(0);
    await expect(newsletter.getByText(/opening date|opens? (on|at)|join|success|waitlist/i)).toHaveCount(0);
    await expect(editorial.locator("img")).toHaveCount(0);
    await expect(editorial.locator("img[src*='photo-1516321318423-f06f85e504b3']")).toHaveCount(0);
    await expect(editorial.getByAltText("A quiet desk prepared for writing.")).toHaveCount(0);
    await expect(editorial.getByText("A quiet desk prepared for writing.", { exact: true })).toHaveCount(0);
    await expect(editorial.locator("input, button, form, [type='submit']")).toHaveCount(0);
    await expect(editorial.getByText(/Add|\$\d|£\d|€\d/)).toHaveCount(0);
    await expect(editorial).toHaveAttribute("data-presentation", "typography-led");

    const minimumCopySize = await page.locator(".editorial-copy").evaluate((node) => parseFloat(getComputedStyle(node).fontSize));
    expect(minimumCopySize).toBeGreaterThanOrEqual(14);
    const width = await page.evaluate(() => ({ client: document.documentElement.clientWidth, scroll: document.documentElement.scrollWidth }));
    expect(width.scroll).toBeLessThanOrEqual(width.client);

    await page.screenshot({
      path: `output/playwright/ui-task2/${viewport.name}-newsletter-editorial.png`,
      fullPage: true,
    });
  });
}
