import { expect, test } from "playwright/test";

const storageKey = "slow-paper.local-cart.v1";

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await page.evaluate((key) => window.localStorage.removeItem(key), storageKey);
  await page.reload();
});

test("catalog categories report truthful counts and empty states", async ({ page }) => {
  const shop = page.locator("#shop");
  const categories = ["Fountain Pens", "Inks", "Ballpoint & Rollerball Pens", "Paper", "Desk Accessories", "Leather Accessories", "Refills & Converters", "Gift Sets"];

  for (const category of categories) {
    await page.getByRole("button", { name: category, exact: true }).click();
    await expect(shop.getByRole("heading", { name: new RegExp(category) })).toBeVisible();
    await expect(shop.getByRole("status")).toHaveText(category === "Fountain Pens" ? "1 product" : "0 products");

    if (category === "Fountain Pens") {
      await expect(shop.locator(".product-grid")).toHaveAttribute("data-product-count", "1");
      await expect(shop.locator(".product-card")).toHaveCount(1);
      const product = shop.locator(".product-card");
      await expect(product).toContainText("The Carousel Fountain Pen");
      await expect(product).toContainText("Malibu Blush");
      await expect(product.locator(".product-title-link")).toHaveAttribute(
        "href",
        "/products/limited-edition-the-carousel-fountain-pen-malibu-blush",
      );
    } else {
      await expect(shop.locator(".product-card")).toHaveCount(0);
      await expect(shop.getByText("No approved products are listed in this category yet.", { exact: true })).toBeVisible();
      await expect(shop.getByRole("button", { name: "Browse Fountain Pens", exact: true })).toBeVisible();
    }
  }
});

test("empty-state browse action returns to the real catalog with focus and scroll context", async ({ page }) => {
  await page.getByRole("button", { name: "Paper", exact: true }).click();
  const browse = page.getByRole("button", { name: "Browse Fountain Pens", exact: true });
  await browse.click();

  await expect(page.getByRole("button", { name: "Fountain Pens", exact: true })).toHaveClass(/active/);
  await expect(page.locator("#shop")).toBeInViewport();
  await expect(page.locator("#shop")).toBeFocused();
  await expect(page.locator("#shop .product-card")).toHaveCount(1);
});

test("production contains no unsupported kit commerce or invented kit contents", async ({ page }) => {
  for (const unsupported of [
    "Pen Pal Starter Kit",
    "Journaling Starter Kit",
    "Add kit to bag",
    "Cotton letter sheets",
    "Matching envelopes",
    "Wax seal practice cards",
    "Postal label sheet",
    "Lay-flat journal",
    "Washi tape trio",
    "Sticker library",
    "Ink pen and tabs",
  ]) {
    await expect(page.getByText(unsupported, { exact: true })).toHaveCount(0);
  }
  await expect(page.locator("#kits button")).toHaveCount(0);
});

test("production makes no launch, incoming-stock, or waitlist promises", async ({ page }) => {
  const pageCopy = (await page.locator("body").innerText()).toLowerCase();
  for (const unsupportedPromise of ["before launch", "coming soon", "incoming stock", "join waitlist", "new paper drops"]) {
    expect(pageCopy).not.toContain(unsupportedPromise);
  }
});

test("newsletter and footer expose no unsupported transaction or authorization claims", async ({ page }) => {
  const newsletter = page.locator(".newsletter-section");
  await expect(newsletter.getByText("The midnight list is not open yet.", { exact: true })).toBeVisible();
  await expect(newsletter.locator("input, form, button")).toHaveCount(0);
  await expect(newsletter.getByText(/join|success|waitlist|opening date/i)).toHaveCount(0);
  await expect(page.getByText(/You are on the list/)).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Payment methods" })).toHaveCount(0);
  for (const brand of ["Visa", "Mastercard", "American Express", "PayPal", "Apple Pay"]) {
    await expect(page.getByLabel(brand, { exact: true })).toHaveCount(0);
  }
  await expect(page.getByText(/ADVANINCH ONE|All Rights Reserved/)).toHaveCount(0);
});

test("the shopping bag is an accessible persistent variant-aware local preview", async ({ page }) => {
  const bagTrigger = page.getByRole("button", { name: "Open shopping bag" });
  await expect(bagTrigger).toContainText("0");

  await bagTrigger.click();
  const dialog = page.getByRole("dialog", { name: "Shopping bag" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText("Your bag is waiting for paper.")).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Close shopping bag" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(bagTrigger).toBeFocused();

  await page.getByRole("button", { name: "Add to bag" }).click();
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText("Malibu Blush / Medium Nib", { exact: true })).toBeVisible();
  await expect(dialog.getByText("SP-DW-0001-MALIBU-M", { exact: true })).toBeVisible();
  await expect(dialog.locator(".cart-footer strong")).toHaveText("$22.00");
  const checkout = dialog.getByRole("button", {
    name: "Checkout unavailable",
  });
  await expect(checkout).toBeDisabled();
  await expect(dialog.getByText("Checkout is not enabled in this local preview.", { exact: true })).toBeVisible();

  await dialog.getByRole("button", { name: "Increase quantity" }).click();
  await expect(dialog.getByText("2", { exact: true })).toBeVisible();
  await expect(dialog.locator(".cart-footer strong")).toHaveText("$44.00");
  await dialog.getByRole("button", { name: "Decrease quantity" }).click();
  await expect(dialog.getByText("1", { exact: true })).toBeVisible();
  await dialog.getByRole("button", { name: /Remove The Carousel Fountain Pen/ }).click();
  await expect(dialog.getByText("Your bag is waiting for paper.")).toBeVisible();

  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Add to bag" }).click();
  await expect(dialog.getByText("SP-DW-0001-MALIBU-M", { exact: true })).toBeVisible();
  await page.reload();
  await expect(bagTrigger).toContainText("1");
  await bagTrigger.click();
  await expect(dialog.getByText("SP-DW-0001-MALIBU-M", { exact: true })).toBeVisible();
});

test("the shopping bag backdrop is presentational and closes only from outside the dialog", async ({ page }) => {
  const bagTrigger = page.getByRole("button", { name: "Open shopping bag" });
  await bagTrigger.click();

  const dialog = page.getByRole("dialog", { name: "Shopping bag" });
  const backdrop = page.locator("[data-cart-backdrop]");
  await expect(backdrop).toBeVisible();
  await expect(backdrop).toHaveAttribute("aria-hidden", "true");
  await expect(backdrop).not.toHaveAttribute("tabindex", /.+/);
  expect(await backdrop.evaluate((node) => getComputedStyle(node).backgroundColor)).not.toBe("rgba(0, 0, 0, 0)");

  await dialog.click({ position: { x: 20, y: 20 } });
  await expect(dialog).toBeVisible();
  await backdrop.click({ position: { x: 10, y: 10 } });
  await expect(dialog).toBeHidden();
  await expect(bagTrigger).toBeFocused();
});

test("adding from the product card returns focus to that Add button", async ({ page }) => {
  const add = page.getByRole("button", { name: "Add to bag" });
  await add.click();
  await expect(page.getByRole("dialog", { name: "Shopping bag" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(add).toBeFocused();
});

test("repeated successful actions produce distinct live-region updates", async ({ page }) => {
  await page.evaluate(() => {
    const updates: string[] = [];
    const observer = new MutationObserver(() => {
      const region = document.querySelector<HTMLElement>("[data-cart-announcement]");
      if (region?.dataset.announcementSequence) updates.push(region.dataset.announcementSequence);
    });
    observer.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true });
    (window as typeof window & { __cartUpdates?: string[] }).__cartUpdates = updates;
  });
  await page.getByRole("button", { name: "Add to bag" }).click();
  const dialog = page.getByRole("dialog", { name: "Shopping bag" });
  await dialog.getByRole("button", { name: "Increase quantity" }).click();
  await dialog.getByRole("button", { name: "Decrease quantity" }).click();
  await dialog.getByRole("button", { name: "Increase quantity" }).click();
  await expect.poll(() => page.evaluate(() => new Set((window as typeof window & { __cartUpdates?: string[] }).__cartUpdates).size)).toBeGreaterThanOrEqual(4);
});

test("drawer labels come from the resolved product and variant", async ({ page }) => {
  await page.getByRole("button", { name: "Add to bag" }).click();
  const dialog = page.getByRole("dialog", { name: "Shopping bag" });
  await expect(dialog.getByText("Medium (1.0 mm)", { exact: true })).toBeVisible();
  await expect(dialog.getByRole("button", { name: /Remove The Carousel Fountain Pen/ })).toBeVisible();
});

test("hydration rejects stale, unknown, and unavailable Fine stored lines", async ({ page }) => {
  await page.evaluate((key) => localStorage.setItem(key, JSON.stringify({
    version: 1,
    lines: [
      { productId: "sp-dw-0001", localVariantId: "sp-dw-0001-f", quantity: 1 },
      { productId: "missing", localVariantId: "missing", quantity: 1 },
      { productId: "stale", localVariantId: "sp-dw-0001-m", quantity: 1 },
    ],
  })), storageKey);
  await page.reload();
  await expect(page.getByRole("button", { name: "Open shopping bag" })).toContainText("0");
  await page.getByRole("button", { name: "Open shopping bag" }).click();
  await expect(page.getByRole("dialog", { name: "Shopping bag" }).getByText("Your bag is waiting for paper.")).toBeVisible();
});

test("poisoned mixed-currency storage hydrates to a visible sanitized USD bag", async ({ page }) => {
  await page.evaluate((key) => localStorage.setItem(key, JSON.stringify({
    version: 1,
    lines: [
      { productId: "sp-dw-0001", localVariantId: "sp-dw-0001-m", quantity: 1, currency: "USD" },
      { productId: "sp-dw-0001", localVariantId: "sp-dw-0001-m", quantity: 3, currency: "CAD" },
    ],
  })), storageKey);
  await page.reload();

  const bagTrigger = page.getByRole("button", { name: "Open shopping bag" });
  await expect(bagTrigger).toContainText("1");
  await bagTrigger.click();
  const dialog = page.getByRole("dialog", { name: "Shopping bag" });
  await expect(dialog.locator(".cart-line")).toHaveCount(1);
  await expect(dialog.locator(".cart-price")).toHaveText("$22.00");
  await expect(dialog.locator(".cart-price")).toHaveAttribute("data-currency", "USD");
  await expect(dialog.locator(".cart-footer strong")).toHaveText("$22.00");
  await expect(dialog.locator(".cart-footer strong")).toHaveAttribute("data-currency", "USD");
  await expect.poll(() => page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? "null"), storageKey)).toEqual({
    version: 1,
    lines: [{ productId: "sp-dw-0001", localVariantId: "sp-dw-0001-m", quantity: 1, currency: "USD" }],
  });
  await page.screenshot({ path: "output/playwright/task7/open-bag-usd-subtotal-1440x1000.png", fullPage: true });
  await dialog.getByRole("button", { name: "Close shopping bag" }).click();
  await page.locator(".product-title-link").click();
  await expect(page.locator(".product-detail-price")).toHaveText("$22.00");
  await expect(page.locator(".product-detail-price")).toHaveAttribute("data-currency", "USD");
  await page.screenshot({ path: "output/playwright/task7/pdp-usd-1440x1000.png", fullPage: true });
});

test("a stored line plus an immediate add persists the combined quantity", async ({ page }) => {
  await page.evaluate((key) => localStorage.setItem(key, JSON.stringify({
    version: 1,
    lines: [{ productId: "sp-dw-0001", localVariantId: "sp-dw-0001-m", quantity: 1 }],
  })), storageKey);
  await page.reload();
  await page.getByRole("button", { name: "Add to bag" }).click();
  const dialog = page.getByRole("dialog", { name: "Shopping bag" });
  await expect(dialog.locator(".quantity-control span")).toHaveText("2");
  await page.reload();
  await expect(page.getByRole("button", { name: "Open shopping bag" })).toContainText("2");
});

test("the shopping bag contains keyboard focus in both directions", async ({ page }) => {
  await page.getByRole("button", { name: "Add to bag" }).click();
  const close = page.getByRole("button", { name: "Close shopping bag" });
  await expect(close).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(page.getByRole("button", { name: /Remove The Carousel Fountain Pen/ })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(close).toBeFocused();
});

test("the focus trap recovers when focus moves outside the open drawer", async ({ page }) => {
  await page.getByRole("button", { name: "Add to bag" }).click();
  const close = page.getByRole("button", { name: "Close shopping bag" });
  const remove = page.getByRole("button", { name: /Remove The Carousel Fountain Pen/ });
  const outside = page.getByRole("button", { name: "Search" });

  await outside.focus();
  await page.keyboard.press("Tab");
  await expect(close).toBeFocused();

  await outside.focus();
  await page.keyboard.press("Shift+Tab");
  await expect(remove).toBeFocused();
});

test("removing the last line immediately moves focus to the dialog Close button", async ({ page }) => {
  await page.getByRole("button", { name: "Add to bag" }).click();
  const dialog = page.getByRole("dialog", { name: "Shopping bag" });
  await dialog.getByRole("button", { name: /Remove The Carousel Fountain Pen/ }).click();
  await expect(dialog.getByRole("button", { name: "Close shopping bag" })).toBeFocused();
});

test("decrementing the last unit immediately moves focus to the dialog Close button", async ({ page }) => {
  await page.getByRole("button", { name: "Add to bag" }).click();
  const dialog = page.getByRole("dialog", { name: "Shopping bag" });
  await dialog.getByRole("button", { name: "Decrease quantity" }).click();
  await expect(dialog.getByRole("button", { name: "Close shopping bag" })).toBeFocused();
});

const productPath = "/products/limited-edition-the-carousel-fountain-pen-malibu-blush";
const mediumVariantId = "sp-dw-0001-m";

function isCanonicalMediumProductUrl(url: URL) {
  return url.pathname === productPath && url.searchParams.get("variant") === mediumVariantId;
}

test("the real product card image and title navigate and Back restores the selected catalog area", async ({ page }) => {
  const deskWriting = page.getByRole("button", { name: "Fountain Pens" });
  await deskWriting.click();
  await expect(deskWriting).toHaveClass(/active/);

  const card = page.locator(".product-card").filter({ hasText: "The Carousel Fountain Pen — Malibu Blush" });
  const mediaLink = card.locator("a.product-media");
  const titleLink = card.locator(".product-title-link");
  await expect(mediaLink).toHaveAttribute("href", productPath);
  await expect(titleLink).toHaveAttribute("href", productPath);

  await mediaLink.click();
  await expect(page).toHaveURL(isCanonicalMediumProductUrl);
  await page.goBack();
  await expect(page).toHaveURL(/\/$/);
  await expect(deskWriting).toHaveClass(/active/);
  await expect(card).toBeInViewport();

  await expect(titleLink).toHaveAttribute("href", productPath);
  await titleLink.click();
  await expect(page).toHaveURL(isCanonicalMediumProductUrl);
});

test("a Medium PDP addition persists on home with the same bag count and subtotal", async ({ page }) => {
  const card = page.locator(".product-card").filter({ hasText: "The Carousel Fountain Pen — Malibu Blush" });
  await card.locator(".product-title-link").click();
  await page.getByRole("button", { name: "Add Medium to bag" }).click();
  const dialog = page.getByRole("dialog", { name: "Shopping bag" });
  await expect(page.getByRole("button", { name: "Open shopping bag" })).toContainText("1");
  await expect(dialog.locator(".cart-footer strong")).toHaveText("$22.00");
  await page.keyboard.press("Escape");

  await page.goBack();
  const bagTrigger = page.getByRole("button", { name: "Open shopping bag" });
  await expect(bagTrigger).toContainText("1");
  await bagTrigger.click();
  await expect(page.getByRole("dialog", { name: "Shopping bag" }).locator(".cart-footer strong")).toHaveText("$22.00");
});

test("the real product route resolves variants truthfully and adds Medium", async ({ page, request }) => {
  expect((await request.get(productPath)).status()).toBe(200);
  expect((await request.get("/products/not-a-real-product")).status()).toBe(404);

  await page.goto(productPath);
  const breadcrumb = page.getByRole("navigation", { name: "Breadcrumb" });
  await expect(breadcrumb.getByRole("link", { name: "Store" })).toHaveAttribute("href", "/");
  await expect(breadcrumb.getByRole("link", { name: "Fountain Pens" })).toHaveAttribute("href", "/#shop");
  await expect(page.getByRole("button", { name: /^View product image/ })).toHaveCount(5);
  const medium = page.getByRole("radio", { name: /Medium/ });
  const fine = page.getByRole("radio", { name: /Fine/ });
  await expect(medium).toBeChecked();
  await expect(page.getByText("Available", { exact: true })).toBeVisible();
  await expect(fine).toBeDisabled();
  await expect(page.getByText("Fine (0.7 mm) is unavailable.", { exact: true })).toBeVisible();
  await expect(page.getByText("SP-DW-0001-MALIBU-M", { exact: true })).toBeVisible();
  await medium.click();
  await expect(page).toHaveURL(/\?variant=sp-dw-0001-m$/);
  await page.getByRole("button", { name: "Add Medium to bag" }).click();
  await expect(page.getByRole("dialog", { name: "Shopping bag" }).getByText("SP-DW-0001-MALIBU-M", { exact: true })).toBeVisible();
});

test("direct navigation consumes the valid local variant query on initial render", async ({ page }) => {
  await page.goto(`${productPath}?variant=sp-dw-0001-m`);
  await expect(page.getByRole("radio", { name: /Medium/ })).toBeChecked();
  await expect(page.getByTestId("product-gallery-main")).toHaveAttribute("data-image-index", "3");
  await expect(page.getByText("SP-DW-0001-MALIBU-M", { exact: true })).toBeVisible();
  await expect(page).toHaveURL(/\?variant=sp-dw-0001-m$/);
});

for (const query of ["missing", "sp-dw-0001-f"]) {
  test(`the ${query} variant query falls back without cart mutation`, async ({ page }) => {
    await page.goto(`${productPath}?variant=${query}`);
    await expect(page.getByRole("radio", { name: /Medium/ })).toBeChecked();
    await expect(page).toHaveURL(new RegExp(`\\?variant=sp-dw-0001-m$`));
    await expect(page.getByRole("button", { name: "Open shopping bag" })).toContainText("0");
  });
}

test("the gallery supports keyboard and pointer navigation", async ({ page }) => {
  await page.goto(productPath);
  const hero = page.getByTestId("product-gallery-main");
  const thumbnails = page.getByRole("button", { name: /^View product image/ });
  await thumbnails.nth(1).focus();
  await page.keyboard.press("Enter");
  await expect(hero).toHaveAttribute("data-image-index", "1");
  await page.keyboard.press("ArrowRight");
  await expect(hero).toHaveAttribute("data-image-index", "2");
  await expect(thumbnails.nth(2)).toBeFocused();
  await page.keyboard.press("ArrowLeft");
  await expect(hero).toHaveAttribute("data-image-index", "1");
  await expect(thumbnails.nth(1)).toBeFocused();
  await hero.dispatchEvent("pointerdown", { clientX: 280, pointerId: 1, pointerType: "touch" });
  await hero.dispatchEvent("pointerup", { clientX: 80, pointerId: 1, pointerType: "touch" });
  await expect(hero).toHaveAttribute("data-image-index", "2");
});

test("the zoom dialog traps focus, closes on Escape, and restores focus", async ({ page }) => {
  await page.goto(productPath);
  const zoom = page.getByRole("button", { name: "Zoom product image" });
  await zoom.click();
  const dialog = page.getByRole("dialog", { name: "Zoomed product image" });
  const close = dialog.getByRole("button", { name: "Close zoomed image" });
  await expect(close).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(close).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(close).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(zoom).toBeFocused();
});
