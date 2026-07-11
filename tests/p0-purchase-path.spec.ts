import { expect, test } from "playwright/test";

const storageKey = "slow-paper.local-cart.v1";

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await page.evaluate((key) => window.localStorage.removeItem(key), storageKey);
  await page.reload();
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
    name: "Checkout is not enabled in this local preview.",
  });
  await expect(checkout).toBeDisabled();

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
