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
  await expect(dialog.getByText("Medium", { exact: true })).toBeVisible();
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
  await dialog.getByRole("button", { name: "Remove Malibu Blush" }).click();
  await expect(dialog.getByText("Your bag is waiting for paper.")).toBeVisible();

  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Add to bag" }).click();
  await expect(dialog.getByText("SP-DW-0001-MALIBU-M", { exact: true })).toBeVisible();
  await page.reload();
  await expect(bagTrigger).toContainText("1");
  await bagTrigger.click();
  await expect(dialog.getByText("SP-DW-0001-MALIBU-M", { exact: true })).toBeVisible();
});

test("the shopping bag contains keyboard focus in both directions", async ({ page }) => {
  await page.getByRole("button", { name: "Add to bag" }).click();
  const close = page.getByRole("button", { name: "Close shopping bag" });
  await expect(close).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(page.getByRole("button", { name: "Remove Malibu Blush" })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(close).toBeFocused();
});
