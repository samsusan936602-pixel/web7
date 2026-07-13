import { expect, test, type Page } from "playwright/test";

async function openDeskWriting(page: Page) {
  await page.goto("/");
  const rejectCookies = page.getByRole("button", { name: "Reject nonessential cookies" });
  if (await rejectCookies.isVisible()) await rejectCookies.click();
  await page.getByRole("button", { name: "Fountain Pens", exact: true }).click();
  return page.locator("#shop .product-grid");
}

test("footer and policy pages are English-only, grouped, and honest about preview services", async ({ page }) => {
  await page.goto("/");
  const footer = page.locator("footer.site-footer");
  await expect(footer.getByText("Customer care", { exact: true })).toBeVisible();
  await expect(footer.getByText("Legal", { exact: true })).toBeVisible();
  await expect(footer.getByText("Local review build", { exact: true })).toBeVisible();
  await expect(footer.getByText(/No checkout, payment, shipping, newsletter, or customer support is active/)).toBeVisible();
  await expect(footer.getByRole("link")).toHaveCount(10);

  for (const slug of ["privacy", "terms", "shipping", "returns", "payments", "contact", "accessibility", "cookies", "product-safety"]) {
    await page.goto(`/policies/${slug}`);
    const text = await page.locator("body").innerText();
    expect(text).not.toMatch(/[\u3400-\u9fff\u3040-\u30ff\uac00-\ud7af]/);
    expect(text).toContain("Local review draft - commerce is not enabled");
    expect(text).toMatch(/Last reviewed/i);
    expect(text).not.toMatch(/sample delivery window|newsletter signup is open|checkout is available/i);
  }
});

for (const viewport of [
  { name: "desktop", width: 1440, height: 1000 },
  { name: "laptop", width: 1024, height: 768 },
]) {
  test(`the populated catalog uses a stable multi-card composition at ${viewport.name}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    const grid = await openDeskWriting(page);
    await expect(grid).toHaveAttribute("data-product-count", "21");

    const card = grid.locator('.product-card[data-catalog-status="audited"]');
    await expect(card).toHaveCount(1);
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
    expect(cardBox!.width / gridBox!.width).toBeLessThan(0.35);
    expect(mediaBox!.width / cardBox!.width).toBeGreaterThan(0.85);
    expect(titleBox!.x).toBeGreaterThanOrEqual(cardBox!.x);
    expect(addBox!.x).toBeGreaterThanOrEqual(cardBox!.x);
    expect(optionsBox!.height).toBeLessThanOrEqual(80);

    await expect(card.locator(".product-media")).toHaveAttribute("href", /limited-edition-the-carousel/);
    await expect(card.locator(".product-title-link")).toHaveAttribute("href", /limited-edition-the-carousel/);
    await expect(card.locator(".product-media .add-button")).toHaveCount(0);
    await expect(card.locator(".product-title-link .add-button")).toHaveCount(0);
    await expect(card).toContainText("Medium (1.0 mm)");
    await card.screenshot({ path: `output/playwright/ui-refinement-final/chromium-${viewport.name}-home-featured.png` });
  });
}

for (const viewport of [
  { name: "desktop", width: 1440, height: 1000 },
  { name: "laptop", width: 1024, height: 768 },
  { name: "tablet", width: 768, height: 1024 },
  { name: "mobile", width: 390, height: 844 },
]) {
  test(`shopping bag hierarchy is fixed, scroll-safe, and truthful at ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto("/");
    await dismissCookieBanner(page);
    const trigger = page.getByRole("button", { name: "Open shopping bag" });
    await trigger.click();
    const dialog = page.getByRole("dialog", { name: "Shopping bag" });
    const backdrop = page.locator(".cart-backdrop");
    await expect(backdrop).toHaveAttribute("aria-hidden", "true");
    expect(await backdrop.evaluate((node) => (node as HTMLElement).tabIndex)).toBe(-1);
    await dialog.screenshot({ path: `output/playwright/ui-refinement-final/chromium-${viewport.name}-empty-bag-focused.png` });
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "Add to bag" }).click();

    const line = dialog.locator(".cart-line");
    await expect(line.locator("h3")).toHaveText("The Carousel Fountain Pen — Malibu Blush");
    await expect(line.locator(".cart-variant")).toHaveText("Malibu Blush / Medium Nib");
    await expect(line.locator(".cart-price")).toHaveText("$22.00");
    await expect(line.locator(".cart-sku")).toHaveText("SP-DW-0001-MALIBU-M");
    await expect(dialog.getByRole("button", { name: "Preview checkout unavailable" })).toBeDisabled();
    await expect(dialog.getByText("Preview only — checkout is not active.", { exact: true })).toBeVisible();

    const geometry = await dialog.evaluate((node) => {
      const box = node.getBoundingClientRect();
      const lines = node.querySelector<HTMLElement>(".cart-lines")!;
      return {
        left: box.left,
        right: box.right,
        width: box.width,
        height: box.height,
        overflow: getComputedStyle(node).overflow,
        lineOverflow: getComputedStyle(lines).overflowY,
      };
    });
    expect(geometry.right).toBeLessThanOrEqual(viewport.width + 1);
    expect(geometry.left).toBeGreaterThanOrEqual(-1);
    expect(geometry.height).toBeLessThanOrEqual(viewport.height + 1);
    expect(geometry.overflow).toBe("hidden");
    expect(geometry.lineOverflow).toBe("auto");
    if (viewport.width === 390) expect(geometry.width).toBeGreaterThanOrEqual(viewport.width * 0.92);
    else expect(geometry.width).toBeLessThanOrEqual(440);
    const documentWidth = await page.evaluate(() => ({ client: document.documentElement.clientWidth, scroll: document.documentElement.scrollWidth }));
    expect(documentWidth.scroll).toBeLessThanOrEqual(documentWidth.client);
    await dialog.screenshot({ path: `output/playwright/ui-refinement-final/chromium-${viewport.name}-populated-bag-focused.png` });
  });
}

test("the audited product remains one readable unclipped card at 390px", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const grid = await openDeskWriting(page);
  const card = grid.locator('.product-card[data-catalog-status="audited"]');
  await expect(card).toHaveCount(1);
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
  await card.screenshot({ path: "output/playwright/ui-refinement-final/chromium-mobile-home-featured.png" });
});

test("desktop content reflows at the 200% layout-equivalent viewport", async ({ page }) => {
  const runtimeErrors: string[] = [];
  page.on("pageerror", (error) => runtimeErrors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") runtimeErrors.push(message.text());
  });
  // Chromium page zoom at 200% halves the available CSS layout width. Playwright
  // does not expose a stable browser-zoom API, so 640x900 exercises the same
  // responsive layout width as a 1280x900 desktop viewport at 200% page zoom.
  await page.setViewportSize({ width: 640, height: 900 });
  await page.goto("/");
  await dismissCookieBanner(page);

  const heroHeading = page.locator(".hero h1");
  const bodyCopy = page.locator(".hero p").first();
  const bagButton = page.getByRole("button", { name: "Open shopping bag" });
  const addButton = page.getByRole("button", { name: "Add to bag" });
  const typography = await page.evaluate(() => {
    const measure = (selector: string) => {
      const node = document.querySelector<HTMLElement>(selector)!;
      const style = getComputedStyle(node);
      return {
        fontSize: parseFloat(style.fontSize),
        lineHeight: parseFloat(style.lineHeight),
        lineCount: Math.round(node.getBoundingClientRect().height / parseFloat(style.lineHeight)),
        overflowX: style.overflowX,
        overflowY: style.overflowY,
      };
    };
    return {
      heading: measure(".hero h1"),
      body: measure(".hero p"),
      controlFontSize: parseFloat(getComputedStyle(document.querySelector<HTMLElement>('.site-header button[aria-label="Open shopping bag"]')!).fontSize),
    };
  });
  expect(typography.heading.fontSize).toBeGreaterThanOrEqual(40);
  expect(typography.heading.lineCount).toBeGreaterThan(1);
  expect(typography.heading.lineCount).toBeLessThanOrEqual(4);
  expect(typography.heading.overflowX).not.toBe("hidden");
  expect(typography.heading.overflowY).not.toBe("hidden");
  expect(typography.body.fontSize).toBeGreaterThanOrEqual(14);
  expect(typography.body.lineCount).toBeGreaterThanOrEqual(1);
  expect(typography.body.lineCount).toBeLessThanOrEqual(4);
  expect(typography.body.overflowX).not.toBe("hidden");
  expect(typography.body.overflowY).not.toBe("hidden");
  expect(typography.controlFontSize).toBeGreaterThanOrEqual(12);
  await expect(heroHeading).toBeVisible();
  await expect(bodyCopy).toBeVisible();
  await expect(bagButton).toBeVisible();

  const persistentBox = await bagButton.boundingBox();
  expect(persistentBox).not.toBeNull();
  expect(persistentBox!.x).toBeGreaterThanOrEqual(0);
  expect(persistentBox!.x + persistentBox!.width).toBeLessThanOrEqual(640);
  expect(persistentBox!.y).toBeGreaterThanOrEqual(0);
  expect(persistentBox!.y + persistentBox!.height).toBeLessThanOrEqual(900);

  await addButton.scrollIntoViewIfNeeded();
  await expect(addButton).toBeVisible();
  const addBox = await addButton.boundingBox();
  expect(addBox).not.toBeNull();
  expect(addBox!.x).toBeGreaterThanOrEqual(0);
  expect(addBox!.x + addBox!.width).toBeLessThanOrEqual(640);
  expect(addBox!.y).toBeGreaterThanOrEqual(0);
  expect(addBox!.y + addBox!.height).toBeLessThanOrEqual(900);
  const width = await page.evaluate(() => ({
    client: document.documentElement.clientWidth,
    scroll: document.documentElement.scrollWidth,
  }));
  expect(width.scroll).toBeLessThanOrEqual(width.client);
  await page.screenshot({
    path: "output/playwright/ui-refinement-final/chromium-desktop-200-percent-layout-equivalent-reflow.png",
  });
  expect(runtimeErrors).toEqual([]);
});

const productPath = "/products/limited-edition-the-carousel-fountain-pen-malibu-blush";

async function capturePdpEvidence(page: Page, name: string) {
  await page.screenshot({ path: `output/playwright/ui-refinement-final/chromium-${name}-pdp-top.png` });
  await page.locator(".product-source-facts").scrollIntoViewIfNeeded();
  await page.screenshot({ path: `output/playwright/ui-refinement-final/chromium-${name}-pdp-info-focused.png` });
}

for (const viewport of [
  { name: "desktop", width: 1440, height: 1000, maximumTitleSize: 73.8 },
  { name: "laptop", width: 1024, height: 768, maximumTitleSize: 55.3 },
]) {
  test(`PDP gallery and facts form a compact sticky composition at ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto(productPath);

    const gallery = page.locator(".product-gallery");
    const facts = page.locator(".product-facts");
    const titleSize = await facts.locator("h1").evaluate((node) => parseFloat(getComputedStyle(node).fontSize));
    expect(titleSize).toBeLessThanOrEqual(viewport.maximumTitleSize);
    expect(titleSize).toBeGreaterThanOrEqual(viewport.maximumTitleSize * 0.9);
    await expect(gallery).toHaveCSS("position", "sticky");
    expect(await gallery.evaluate((node) => parseFloat(getComputedStyle(node).top))).toBeGreaterThanOrEqual(12);
    await expect(page.locator(".product-page-header .product-back")).toHaveCount(0);
    await expect(page.getByRole("navigation", { name: "Breadcrumb" })).toContainText("Store / Fountain Pens");
    await expect(page.locator(".product-status")).toContainText("Available");
    await expect(page.locator(".product-status")).toContainText("SP-DW-0001-MALIBU-M");

    const galleryBox = await gallery.boundingBox();
    const viewportHeight = page.viewportSize()!.height;
    expect(galleryBox).not.toBeNull();
    expect(galleryBox!.height).toBeLessThan(viewportHeight - 24);
    if (viewport.width === 1024) {
      const addBox = await page.getByRole("button", { name: "Add Medium to bag" }).boundingBox();
      expect(addBox).not.toBeNull();
      expect(addBox!.y).toBeGreaterThanOrEqual(-1);
      expect(addBox!.y + addBox!.height).toBeLessThanOrEqual(viewport.height + 1);
    }
    await capturePdpEvidence(page, viewport.name);
  });
}

test("PDP mobile thumbnails snap without overflow and specifications stack", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(productPath);

  const rail = page.locator(".product-thumbnails");
  const thumbnails = rail.getByRole("button", { name: /^View product image/ });
  const sizes = await thumbnails.evaluateAll((nodes) => nodes.map((node) => node.getBoundingClientRect().width));
  expect(sizes).toHaveLength(5);
  for (const size of sizes) expect(size).toBeGreaterThanOrEqual(64);
  for (const size of sizes) expect(size).toBeLessThanOrEqual(72);
  await expect(rail).toHaveCSS("overflow-x", "auto");
  expect(await rail.evaluate((node) => getComputedStyle(node).scrollSnapType)).toContain("x");
  await thumbnails.nth(1).focus();
  await page.keyboard.press("ArrowRight");
  await expect(thumbnails.nth(2)).toBeFocused();
  await expect(thumbnails.nth(2)).toHaveAttribute("aria-pressed", "true");

  const specification = page.locator(".product-source-facts dl div").first();
  const [labelBox, valueBox] = await Promise.all([
    specification.locator("dt").boundingBox(),
    specification.locator("dd").boundingBox(),
  ]);
  expect(labelBox).not.toBeNull();
  expect(valueBox).not.toBeNull();
  expect(valueBox!.y).toBeGreaterThanOrEqual(labelBox!.y + labelBox!.height);
  const width = await page.evaluate(() => ({ client: document.documentElement.clientWidth, scroll: document.documentElement.scrollWidth }));
  expect(width.scroll).toBeLessThanOrEqual(width.client);
  await capturePdpEvidence(page, "mobile");
});

test("PDP tablet evidence remains unclipped at 768px", async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 1024 });
  await page.goto(productPath);
  const width = await page.evaluate(() => ({ client: document.documentElement.clientWidth, scroll: document.documentElement.scrollWidth }));
  expect(width.scroll).toBeLessThanOrEqual(width.client);
  await capturePdpEvidence(page, "tablet");
});

const categoryNames = ["Fountain Pens", "Inks", "Ballpoint & Rollerball Pens", "Paper", "Desk Accessories", "Leather Accessories", "Refills & Converters", "Gift Sets"];

async function dismissCookieBanner(page: Page) {
  const rejectCookies = page.getByRole("button", { name: "Reject nonessential cookies" });
  if (await rejectCookies.isVisible()) await rejectCookies.click();
}

test("mobile category dock is a keyboard-operable horizontal scroller without page overflow", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await dismissCookieBanner(page);
  const dock = page.getByRole("region", { name: "Shop categories" });
  const buttons = dock.getByRole("button");

  await expect(buttons).toHaveCount(8);
  await expect(buttons).toHaveText(categoryNames);
  for (const category of categoryNames) {
    const button = dock.getByRole("button", { name: category, exact: true });
    await expect(button).toHaveCount(1);
    await expect(button.locator("svg")).toHaveCount(1);
  }
  await expect(dock.locator('.category-tab[aria-pressed="true"]')).toHaveCount(1);
  const geometry = await buttons.evaluateAll((nodes) => nodes.map((node) => {
    const box = node.getBoundingClientRect();
    return { top: box.top, width: box.width, height: box.height };
  }));
  expect(new Set(geometry.map(({ top }) => Math.round(top))).size).toBe(1);
  for (const box of geometry) {
    expect(box.height).toBeGreaterThanOrEqual(57);
    expect(box.height).toBeLessThanOrEqual(72);
    expect(box.width).toBeGreaterThanOrEqual(135);
    expect(box.width).toBeLessThanOrEqual(137);
  }
  const overflow = await dock.evaluate((node) => ({
    clientWidth: node.clientWidth,
    scrollWidth: node.scrollWidth,
    overflowX: getComputedStyle(node).overflowX,
    touchAction: getComputedStyle(node).touchAction,
  }));
  expect(overflow.scrollWidth).toBeGreaterThan(overflow.clientWidth);
  expect(overflow.overflowX).toBe("auto");
  expect(overflow.touchAction).toContain("pan-x");
  const documentWidth = await page.evaluate(() => ({ client: document.documentElement.clientWidth, scroll: document.documentElement.scrollWidth }));
  expect(documentWidth.scroll).toBeLessThanOrEqual(documentWidth.client);

  await buttons.first().click();
  await expect(buttons.first()).toHaveClass(/active/);
  await expect(buttons.first()).toHaveAttribute("aria-pressed", "true");
  await expect(buttons.nth(3)).toHaveAttribute("aria-pressed", "false");
  const selectedBackground = await buttons.first().evaluate((node) => getComputedStyle(node).backgroundColor);
  await buttons.nth(1).hover();
  expect(await buttons.nth(1).evaluate((node) => getComputedStyle(node).backgroundColor)).not.toBe(selectedBackground);
  await buttons.first().focus();
  await page.keyboard.press("Tab");
  await expect(buttons.nth(1)).toBeFocused();
  expect(await buttons.nth(1).evaluate((node) => getComputedStyle(node).backgroundColor)).not.toBe(selectedBackground);
  await expect(buttons.nth(1)).toHaveCSS("outline-style", "solid");
  await page.mouse.move(0, 0);
  await buttons.first().focus();
  await dock.screenshot({ path: "output/playwright/ui-refinement-final/chromium-mobile-first-category.png" });
  const pageY = await page.evaluate(() => scrollY);
  await buttons.first().focus();
  for (let index = 1; index < categoryNames.length; index += 1) await page.keyboard.press("Tab");
  await expect(buttons.last()).toBeFocused();
  await page.keyboard.press("Space");
  await expect(buttons.last()).toHaveClass(/active/);
  await expect(buttons.last()).toHaveAttribute("aria-pressed", "true");
  await expect(buttons.first()).toHaveAttribute("aria-pressed", "false");
  await expect(dock.locator('.category-tab[aria-pressed="true"]')).toHaveCount(1);
  await expect(page.locator("#shop").getByRole("heading", { name: "Gift Sets", exact: true })).toBeVisible();
  await expect.poll(() => buttons.last().evaluate((node) => {
    const item = node.getBoundingClientRect();
    const dockBox = node.parentElement!.getBoundingClientRect();
    return item.right <= dockBox.right + 1;
  })).toBe(true);
  const focusedPosition = await buttons.last().evaluate((node) => {
    const item = node.getBoundingClientRect();
    const dockBox = node.parentElement!.getBoundingClientRect();
    return { left: item.left, right: item.right, dockLeft: dockBox.left, dockRight: dockBox.right };
  });
  expect(focusedPosition.left).toBeGreaterThanOrEqual(focusedPosition.dockLeft - 1);
  expect(focusedPosition.right).toBeLessThanOrEqual(focusedPosition.dockRight + 1);
  expect(await page.evaluate(() => scrollY)).toBe(pageY);
  await dock.screenshot({ path: "output/playwright/ui-refinement-final/chromium-mobile-last-category.png" });
});

for (const viewport of [
  { name: "tablet", width: 768, height: 1024 },
  { name: "laptop", width: 1024, height: 768 },
  { name: "desktop", width: 1440, height: 1000 },
]) {
  test(`category dock preserves its non-mobile layout at ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto("/");
    await dismissCookieBanner(page);
    const dock = page.getByRole("region", { name: "Shop categories" });
    const buttons = dock.getByRole("button");
    await expect(buttons).toHaveCount(8);
    expect(await dock.evaluate((node) => node.scrollWidth)).toBeLessThanOrEqual(await dock.evaluate((node) => node.clientWidth));
    await buttons.first().click();
    await expect(buttons.first()).toHaveAttribute("aria-pressed", "true");
    const geometry = await buttons.evaluateAll((nodes) => nodes.map((node) => {
      const box = node.getBoundingClientRect();
      return { top: Math.round(box.top), left: Math.round(box.left), width: box.width };
    }));
    if (viewport.width === 768) {
      expect(geometry[0].top).toBe(geometry[1].top);
      expect(geometry[2].top).toBe(geometry[3].top);
      expect(geometry[0].top).toBeLessThan(geometry[2].top);
      expect(geometry[2].top).toBeLessThan(geometry[4].top);
      expect(new Set(geometry.map(({ top }) => top)).size).toBe(4);
      expect(Math.max(...geometry.map(({ width }) => width)) - Math.min(...geometry.map(({ width }) => width))).toBeLessThanOrEqual(1);
    } else {
      expect(new Set(geometry.map(({ top }) => top)).size).toBe(2);
      expect(Math.max(...geometry.map(({ width }) => width)) - Math.min(...geometry.map(({ width }) => width))).toBeLessThanOrEqual(1);
    }
    await expect.poll(async () => {
      const [selectedBackground, unselectedBackground] = await Promise.all([
        buttons.first().evaluate((node) => getComputedStyle(node).backgroundColor),
        buttons.nth(1).evaluate((node) => getComputedStyle(node).backgroundColor),
      ]);
      return selectedBackground !== unselectedBackground;
    }).toBe(true);
    await dock.screenshot({ path: `output/playwright/ui-refinement-final/chromium-${viewport.name}-category-dock.png` });
  });
}

for (const viewport of [
  { name: "desktop", width: 1440, height: 1000 },
  { name: "laptop", width: 1024, height: 768 },
  { name: "tablet", width: 768, height: 1024 },
  { name: "mobile", width: 390, height: 844 },
]) {
  test(`newsletter and editorial preview are truthful and typography-led at ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto("/");
    await dismissCookieBanner(page);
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
      path: `output/playwright/ui-refinement-final/chromium-${viewport.name}-newsletter-editorial.png`,
      fullPage: true,
    });
  });
}
