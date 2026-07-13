import { expect, test, type Locator, type Page } from "playwright/test";

const productPath = "/products/limited-edition-the-carousel-fountain-pen-malibu-blush";
const storageKey = "slow-paper.local-cart.v1";
const viewports = [
  { name: "mobile", width: 390, height: 844 },
  { name: "tablet", width: 768, height: 1024 },
  { name: "laptop", width: 1024, height: 768 },
  { name: "desktop", width: 1440, height: 1000 }
] as const;

async function dismissCookie(page: Page) {
  const reject = page.getByRole("button", { name: "Reject nonessential cookies" });
  if (await reject.isVisible()) await reject.click();
}

async function expectNoDocumentOverflow(page: Page) {
  const dimensions = await page.evaluate(() => ({
    clientWidth: document.documentElement.clientWidth,
    scrollWidth: document.documentElement.scrollWidth
  }));
  expect(dimensions.scrollWidth, "document horizontal overflow").toBeLessThanOrEqual(dimensions.clientWidth);
}

async function expectUnclipped(locator: Locator, label: string) {
  await expect(locator, label).toBeVisible();
  await locator.scrollIntoViewIfNeeded();
  const box = await locator.boundingBox();
  expect(box, `${label} bounding box`).not.toBeNull();
  const clipping = await locator.evaluate((node) => {
    const rect = node.getBoundingClientRect();
    const clippingValues = new Set(["auto", "clip", "hidden", "scroll"]);
    const ancestors = [];
    for (let ancestor = node.parentElement; ancestor; ancestor = ancestor.parentElement) {
      const style = getComputedStyle(ancestor);
      const clipsX = clippingValues.has(style.overflowX);
      const clipsY = clippingValues.has(style.overflowY);
      if (!clipsX && !clipsY) continue;
      const ancestorRect = ancestor.getBoundingClientRect();
      ancestors.push({
        clipsX,
        clipsY,
        left: ancestorRect.left + ancestor.clientLeft,
        right: ancestorRect.left + ancestor.clientLeft + ancestor.clientWidth,
        top: ancestorRect.top + ancestor.clientTop,
        bottom: ancestorRect.top + ancestor.clientTop + ancestor.clientHeight
      });
    }
    return {
      horizontal: node.scrollWidth - node.clientWidth,
      vertical: node.scrollHeight - node.clientHeight,
      rect: { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom },
      viewport: { width: window.innerWidth, height: window.innerHeight },
      ancestors
    };
  });
  const tolerance = 1;
  expect(box!.x, `${label} viewport left`).toBeGreaterThanOrEqual(-tolerance);
  expect(box!.y, `${label} viewport top`).toBeGreaterThanOrEqual(-tolerance);
  expect(box!.x + box!.width, `${label} viewport right`).toBeLessThanOrEqual(clipping.viewport.width + tolerance);
  expect(box!.y + box!.height, `${label} viewport bottom`).toBeLessThanOrEqual(clipping.viewport.height + tolerance);
  expect(clipping.horizontal, `${label} horizontal clipping`).toBeLessThanOrEqual(2);
  expect(clipping.vertical, `${label} vertical clipping`).toBeLessThanOrEqual(2);
  for (const [index, ancestor] of clipping.ancestors.entries()) {
    if (ancestor.clipsX) {
      expect(clipping.rect.left, `${label} ancestor ${index + 1} left crop`).toBeGreaterThanOrEqual(ancestor.left - tolerance);
      expect(clipping.rect.right, `${label} ancestor ${index + 1} right crop`).toBeLessThanOrEqual(ancestor.right + tolerance);
    }
    if (ancestor.clipsY) {
      expect(clipping.rect.top, `${label} ancestor ${index + 1} top crop`).toBeGreaterThanOrEqual(ancestor.top - tolerance);
      expect(clipping.rect.bottom, `${label} ancestor ${index + 1} bottom crop`).toBeLessThanOrEqual(ancestor.bottom + tolerance);
    }
  }
}

async function expectImageUndistorted(image: Locator, label: string) {
  await expect(image, label).toBeVisible();
  const evidence = await image.evaluate((node) => {
    const image = node as HTMLImageElement;
    const box = image.getBoundingClientRect();
    const style = getComputedStyle(image);
    return {
      naturalWidth: image.naturalWidth,
      naturalHeight: image.naturalHeight,
      renderedRatio: box.width / box.height,
      naturalRatio: image.naturalWidth / image.naturalHeight,
      objectFit: style.objectFit
    };
  });
  expect(evidence.naturalWidth, `${label} loaded width`).toBeGreaterThan(0);
  expect(evidence.naturalHeight, `${label} loaded height`).toBeGreaterThan(0);
  if (evidence.objectFit === "fill") {
    expect(Math.abs(evidence.renderedRatio - evidence.naturalRatio), `${label} aspect ratio`).toBeLessThan(0.02);
  } else {
    expect(["contain", "cover", "scale-down"], `${label} object-fit`).toContain(evidence.objectFit);
  }
}

async function expectDrawerOnscreen(page: Page) {
  const drawer = page.getByRole("dialog", { name: "Shopping bag" });
  await expect(drawer).toBeVisible();
  const geometry = await drawer.evaluate((node) => {
    const rect = node.getBoundingClientRect();
    return {
      left: rect.left,
      right: rect.right,
      top: rect.top,
      bottom: rect.bottom,
      viewportWidth: window.innerWidth,
      viewportHeight: window.innerHeight
    };
  });
  expect(geometry.left, "drawer offscreen left").toBeGreaterThanOrEqual(-1);
  expect(geometry.right, "drawer offscreen right").toBeLessThanOrEqual(geometry.viewportWidth + 1);
  expect(geometry.top, "drawer offscreen top").toBeGreaterThanOrEqual(-1);
  expect(geometry.bottom, "drawer offscreen bottom").toBeLessThanOrEqual(geometry.viewportHeight + 1);

  const overlappingControls = await drawer.locator("button:visible").evaluateAll((nodes) => {
    const boxes = nodes.map((node) => node.getBoundingClientRect());
    let overlaps = 0;
    for (let index = 0; index < boxes.length; index += 1) {
      for (let other = index + 1; other < boxes.length; other += 1) {
        const a = boxes[index];
        const b = boxes[other];
        if (a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top) overlaps += 1;
      }
    }
    return overlaps;
  });
  expect(overlappingControls, "overlapping drawer controls").toBe(0);
}

async function capture(page: Page, browserName: string, viewportName: string, state: string) {
  await page.screenshot({
    path: `output/playwright/ui-refinement-final/${browserName}-${viewportName}-${state}.png`,
    fullPage: true
  });
}

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await page.evaluate((key) => localStorage.removeItem(key), storageKey);
  await page.reload();
  await dismissCookie(page);
});

for (const viewport of viewports) {
  test(`${viewport.name} purchase-path states remain visually usable`, async ({ page, browserName }) => {
    await page.setViewportSize(viewport);

    if (viewport.name === "mobile") {
      await page.evaluate(() => {
        const crop = document.createElement("div");
        crop.dataset.unclippedProbe = "crop";
        crop.style.cssText = "position:fixed;left:0;top:0;width:20px;height:20px;overflow:hidden";
        const action = document.createElement("button");
        action.textContent = "Probe";
        action.setAttribute("aria-label", "Clipped action probe");
        action.style.cssText = "width:120px;height:40px;white-space:nowrap";
        crop.append(action);
        document.body.append(crop);
      });
      await expect(expectUnclipped(page.getByRole("button", { name: "Clipped action probe" }), "synthetic clipped action"))
        .rejects.toThrow();
      await page.locator('[data-unclipped-probe="crop"]').evaluate((node) => node.remove());
    }

    await expectNoDocumentOverflow(page);
    await expectUnclipped(page.getByRole("button", { name: "Add to bag" }), "home primary action");
    await expectImageUndistorted(
      page.locator('.product-card[data-catalog-status="audited"] .product-media img'),
      "home product image",
    );
    await capture(page, browserName, viewport.name, "home");

    await page.getByRole("button", { name: "Inks", exact: true }).click();
    const emptyState = page.locator("#shop .catalog-empty-state");
    await expect(page.locator("#shop").getByRole("status")).toHaveText("0 products");
    await expect(page.locator("#shop .product-card")).toHaveCount(0);
    await expect(emptyState.getByText("No preview products are listed in this category yet.", { exact: true })).toBeVisible();
    await expectUnclipped(emptyState, "Inks empty state");
    await expectUnclipped(emptyState.getByRole("button", { name: "Browse Fountain Pens" }), "empty-state action");
    await expectUnclipped(page.getByRole("button", { name: "Inks", exact: true }), "active Inks category");
    await expectNoDocumentOverflow(page);
    await capture(page, browserName, viewport.name, "empty-inks");

    await page.getByRole("button", { name: "Open shopping bag" }).click();
    await expectDrawerOnscreen(page);
    await expectNoDocumentOverflow(page);
    await capture(page, browserName, viewport.name, "empty-bag");
    await page.keyboard.press("Escape");

    await page.getByRole("button", { name: "Fountain Pens", exact: true }).click();
    await page.getByRole("button", { name: "Add to bag" }).click();
    await expectDrawerOnscreen(page);
    await expectUnclipped(page.getByRole("button", { name: "Preview checkout unavailable" }), "bag unavailable action");
    await expectImageUndistorted(page.getByRole("dialog", { name: "Shopping bag" }).locator("img"), "bag product image");
    await expectNoDocumentOverflow(page);
    await capture(page, browserName, viewport.name, "populated-bag");
    await page.keyboard.press("Escape");

    await page.goto(productPath);
    await expectUnclipped(page.getByRole("button", { name: "Add Medium to bag" }), "PDP primary action");
    await expectImageUndistorted(page.getByTestId("product-gallery-main").locator("img"), "PDP product image");
    await expectNoDocumentOverflow(page);
    await capture(page, browserName, viewport.name, "pdp");

    await page.locator(".product-source-facts").scrollIntoViewIfNeeded();
    await capture(page, browserName, viewport.name, "pdp-info");

    await page.getByRole("button", { name: "Zoom product image" }).click();
    const zoom = page.getByRole("dialog", { name: "Zoomed product image" });
    await expect(zoom).toBeVisible();
    await expectImageUndistorted(zoom.locator("img"), "zoom product image");
    await expectNoDocumentOverflow(page);
    await capture(page, browserName, viewport.name, "zoom");
  });
}
