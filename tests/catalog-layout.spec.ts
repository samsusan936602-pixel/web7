import { expect, test, type Page } from "playwright/test";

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

async function installAdversarialCards(page: Page) {
  await page.locator(".product-grid").evaluate((grid) => {
    const source = grid.querySelector<HTMLElement>(".product-card");
    if (!source) throw new Error("A real catalog card is required before installing test fixtures");

    const fixtures = [
      { title: "Ink", price: "$9.99", description: "A concise desk note.", stock: "In stock", fit: "cover" },
      {
        title: "The Extraordinarily Long Midnight Correspondence Fountain Pen Collection",
        price: "$59.99 $49.99",
        description: "A deliberately long description that spans several lines to verify that every action remains aligned across a demanding catalog row.",
        stock: "Few left",
        fit: "cover"
      },
      { title: "Portrait Notebook", price: "$24.00", description: "Portrait source image.", stock: "Sold out", fit: "contain" },
      {
        title: "Maximum Option Writing Set",
        price: "$39.00",
        description: "Color: Moon Blue · Size: Large · Nib: Fine · Set: Complete",
        stock: "Preorder",
        fit: "cover"
      }
    ];

    grid.replaceChildren(
      ...fixtures.map((fixture) => {
        const card = source.cloneNode(true) as HTMLElement;
        card.querySelector("h3")!.textContent = fixture.title;
        card.querySelector("strong")!.textContent = fixture.price;
        card.querySelector<HTMLElement>(".product-description")!.textContent = fixture.description;
        card.querySelector<HTMLElement>(".stock-chip")!.textContent = fixture.stock;
        card.querySelector<HTMLImageElement>(".product-media img")!.style.objectFit = fixture.fit;
        return card;
      })
    );
  });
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
    await page.locator(".product-card").first().locator(".add-button").click();
    const drawer = page.getByRole("complementary", { name: "Shopping bag" });
    await expect(drawer).toBeVisible();
    await drawer.getByRole("button", { name: "Close shopping bag" }).click();
    await installAdversarialCards(page);

    const cards = page.locator(".product-card");
    await expect(cards).toHaveCount(4);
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
      expect(await image.evaluate((node) => ["cover", "contain"].includes(getComputedStyle(node).objectFit))).toBe(true);
      for (const locator of [card.locator("h3"), card.locator(".product-price-row")]) {
        const clipping = await locator.evaluate((node) => ({
          horizontal: node.scrollWidth - node.clientWidth,
          vertical: node.scrollHeight - node.clientHeight
        }));
        expect(clipping.horizontal).toBeLessThanOrEqual(2);
        expect(clipping.vertical).toBeLessThanOrEqual(2);
      }
      await expect(card.locator(".stock-chip")).toBeVisible();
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
      for (const selector of [".product-media", ".product-title-row", ".product-price-row", ".product-description", ".add-button"]) {
        const tops = await cards.locator(selector).evaluateAll((nodes) =>
          nodes.map((node) => Math.round(node.getBoundingClientRect().top * 10) / 10)
        );
        expect(Math.max(...tops) - Math.min(...tops), `${selector} vertical alignment`).toBeLessThanOrEqual(2);
      }
    }

    expect(errors).toEqual([]);

    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(150);
    await page.screenshot({
      path: `output/playwright/task6/${viewport.name}-${viewport.width}x${viewport.height}.png`,
      fullPage: true
    });
  });
}

test("kit fallback adds the real catalog product", async ({ page }) => {
  await page.goto("/");
  await dismissCookie(page);
  await page.locator("#kits").scrollIntoViewIfNeeded();
  await page.getByLabel("Choose kit type").getByRole("button", { name: "Journaling" }).click();
  await page.getByRole("button", { name: "Add kit to bag" }).click();
  await expect(page.getByRole("complementary", { name: "Shopping bag" })).toContainText("Malibu Blush");
  expect(errors).toEqual([]);
});
