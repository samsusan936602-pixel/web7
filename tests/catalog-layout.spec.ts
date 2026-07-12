import { expect, test, type Page } from "playwright/test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const viewports = [
  { name: "desktop", width: 1440, height: 1000 },
  { name: "laptop", width: 1024, height: 768 },
  { name: "tablet", width: 768, height: 1024 },
  { name: "mobile", width: 390, height: 844 }
] as const;

const errors: string[] = [];

async function dismissCookie(page: Page) {
  const reject = page.getByRole("button", { name: "Reject nonessential cookies" });
  if (await reject.isVisible()) await reject.click();
}

test.beforeEach(async ({ page }) => {
  errors.length = 0;
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(`console: ${message.text()}`);
  });
  page.on("pageerror", (error) => errors.push(`page: ${error.message}`));
});

for (const viewport of viewports) {
  test(`${viewport.name} catalog remains usable and unclipped`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto("/");
    await dismissCookie(page);

    await expect(page.getByText("The Carousel Fountain Pen — Malibu Blush", { exact: true })).toBeVisible();
    await expect(page.locator(".product-card .product-price-row").first()).toContainText("$22.00");
    await page.locator(".product-card").first().locator(".add-button").click();
    const drawer = page.getByRole("complementary", { name: "Shopping bag" });
    await expect(drawer).toBeVisible();
    await drawer.getByRole("button", { name: "Close shopping bag" }).click();
    await page.goto("/catalog-layout-test-only");
    await expect(page.getByRole("heading", { name: "Catalog layout fixture" })).toBeVisible();

    const cards = page.locator(".product-card");
    await expect(cards).toHaveCount(4);
    await expect(page.locator(".product-grid")).not.toHaveAttribute("data-product-count", "1");
    await expect(cards.locator(".product-price-row del")).toHaveCount(1);
    await expect(cards.locator(".product-options").nth(3).locator("div")).toHaveCount(4);
    await expect(page.locator('.product-card[data-stock-status="sold-out"]')).toHaveCount(1);
    await expect(page.locator('.product-card[data-stock-status="sold-out"] .add-button')).toBeDisabled();

    const fixtureLinks = cards.locator("a");
    await expect(fixtureLinks).toHaveCount(8);
    await expect(cards.first().locator("a.product-media")).toHaveAttribute("href", "/products/short");
    await expect(cards.first().locator(".product-title-link")).toHaveAttribute("href", "/products/short");
    await expect(fixtureLinks.locator("button")).toHaveCount(0);
    await expect(cards.locator("a .add-button")).toHaveCount(0);
    for (const link of await fixtureLinks.all()) {
      const box = await link.boundingBox();
      expect(box).not.toBeNull();
      expect(box!.width).toBeGreaterThanOrEqual(24);
      expect(box!.height).toBeGreaterThanOrEqual(24);
    }

    await page.waitForFunction(() =>
      [...document.querySelectorAll<HTMLImageElement>(".product-media img")].every((image) => image.complete && image.naturalWidth > 0)
    );

    const imageEvidence = await cards.locator(".product-media img").evaluateAll((images) =>
      images.map((node) => {
        const image = node as HTMLImageElement;
        const rect = image.getBoundingClientRect();
        return {
          naturalRatio: image.naturalWidth / image.naturalHeight,
          renderedRatio: rect.width / rect.height,
          objectFit: getComputedStyle(image).objectFit
        };
      })
    );
    expect(imageEvidence.some((item) => item.naturalRatio > 1.2), "landscape intrinsic source").toBe(true);
    expect(imageEvidence.some((item) => item.naturalRatio < 0.9), "portrait intrinsic source").toBe(true);
    for (const item of imageEvidence) {
      expect(item.objectFit).toBe("cover");
      expect(item.renderedRatio).toBeGreaterThan(0.7);
      expect(item.renderedRatio).toBeLessThan(0.9);
    }
    const metrics = await page.evaluate(() => ({
      viewportWidth: document.documentElement.clientWidth,
      scrollWidth: document.documentElement.scrollWidth
    }));
    expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.viewportWidth);

    for (const card of await cards.all()) {
      await card.scrollIntoViewIfNeeded();
      const box = await card.boundingBox();
      expect(box).not.toBeNull();
      const image = card.locator(".product-media img");
      const imageBox = await image.boundingBox();
      const mediaBox = await card.locator(".product-media").boundingBox();
      expect(imageBox).not.toBeNull();
      expect(mediaBox).not.toBeNull();
      expect(Math.abs(imageBox!.width - mediaBox!.width)).toBeLessThanOrEqual(1);
      expect(Math.abs(imageBox!.height - mediaBox!.height)).toBeLessThanOrEqual(1);
      for (const locator of [
        card.locator("h3"), card.locator(".product-price-row"), card.locator(".product-description"),
        card.locator(".product-options"), card.locator(".stock-chip"), card.locator(".add-button")
      ]) {
        const clipping = await locator.evaluate((node) => ({
          horizontal: node.scrollWidth - node.clientWidth,
          vertical: node.scrollHeight - node.clientHeight
        }));
        expect(clipping.horizontal).toBeLessThanOrEqual(2);
        expect(clipping.vertical).toBeLessThanOrEqual(2);
      }
      await expect(card.locator(".stock-chip")).toBeVisible();
      const chipStyle = await card.locator(".stock-chip").evaluate((node) => {
        const style = getComputedStyle(node);
        return { fontSize: parseFloat(style.fontSize), color: style.color, text: node.textContent?.trim() };
      });
      expect(chipStyle.fontSize).toBeGreaterThanOrEqual(12);
      expect(chipStyle.color).not.toBe("rgba(0, 0, 0, 0)");
      expect(chipStyle.text?.length).toBeGreaterThan(0);
    }

    const cardBoxes = await cards.evaluateAll((nodes) =>
      nodes.map((node) => {
        const rect = node.getBoundingClientRect();
        return { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom };
      })
    );
    for (let index = 0; index < cardBoxes.length; index += 1) {
      for (let other = index + 1; other < cardBoxes.length; other += 1) {
        const a = cardBoxes[index];
        const b = cardBoxes[other];
        const overlaps = a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
        expect(overlaps, `cards ${index + 1} and ${other + 1} overlap`).toBe(false);
      }
    }

    if (viewport.width >= 1200) {
      for (const selector of [".product-media", ".product-title-row", ".product-price-row", ".product-description", ".product-options", ".add-button"]) {
        const tops = await cards.locator(selector).evaluateAll((nodes) =>
          nodes.map((node) => Math.round(node.getBoundingClientRect().top * 10) / 10)
        );
        expect(Math.max(...tops) - Math.min(...tops), `${selector} vertical alignment`).toBeLessThanOrEqual(2);
      }
    }

    const fallbackRows = await cards.first().evaluate((card) => {
      const style = getComputedStyle(card);
      return { supportsSubgrid: CSS.supports("grid-template-rows", "subgrid"), rows: style.gridTemplateRows };
    });
    expect(fallbackRows.rows).not.toBe("none");
    if (fallbackRows.supportsSubgrid) expect(fallbackRows.rows.split(" ").length).toBeGreaterThanOrEqual(6);

    await cards.first().locator(".add-button").click();
    await expect(page.getByRole("status")).toHaveText("Added Ink");

    expect(errors).toEqual([]);

    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(150);
    await page.screenshot({
      path: `output/playwright/task7/${viewport.name}-${viewport.width}x${viewport.height}.png`,
      fullPage: true
    });
  });
}

test("writing ritual remains editorial and has no unsupported kit commerce", async ({ page }) => {
  await page.goto("/");
  await dismissCookie(page);
  const editorial = page.locator("#kits");
  await editorial.scrollIntoViewIfNeeded();
  await expect(editorial.getByRole("heading", { name: "Make room for the page." })).toBeVisible();
  await expect(editorial).toHaveAttribute("data-presentation", "typography-led");
  await expect(editorial.locator("img, input, button, form")).toHaveCount(0);
  await expect(editorial.getByText(/Add|\$\d|£\d|€\d/)).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("fixture source is owned outside the production app graph", () => {
  const source = readFileSync(resolve("tests/fixtures/catalog-layout-test-only/fixture-client.tsx"), "utf8");
  const config = readFileSync(resolve("playwright.config.ts"), "utf8");
  expect(source).toContain("Catalog layout fixture");
  expect(config).toContain("start-catalog-test-server.mjs");
  expect(config).toContain("reuseExistingServer: false");
});

test("explicit grid fallback aligns every production card region", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/catalog-layout-test-only?fallback=1");
  const cards = page.locator(".product-card");
  await expect(cards).toHaveCount(4);
  for (const selector of [".product-media", ".product-title-row", ".product-price-row", ".product-description", ".product-options", ".add-button"]) {
    const tops = await cards.locator(selector).evaluateAll((nodes) => nodes.map((node) => node.getBoundingClientRect().top));
    expect(Math.max(...tops) - Math.min(...tops), `${selector} fallback alignment`).toBeLessThanOrEqual(2);
    for (const node of await cards.locator(selector).all()) {
      const clipping = await node.evaluate((element) => ({ x: element.scrollWidth - element.clientWidth, y: element.scrollHeight - element.clientHeight }));
      expect(clipping.x).toBeLessThanOrEqual(2);
      expect(clipping.y).toBeLessThanOrEqual(2);
    }
  }
  const computed = await cards.first().evaluate((card) => ({ rows: getComputedStyle(card).gridTemplateRows, row: getComputedStyle(card).gridRow }));
  expect(computed.rows.split(" ")).toHaveLength(6);
  expect(computed.row).not.toContain("span 6");
});
