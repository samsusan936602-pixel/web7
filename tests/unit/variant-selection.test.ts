import assert from "node:assert/strict";
import test from "node:test";
import type { ProductVariant } from "../../src/data/catalog.schema.ts";
import { getOptionNames, getOptionValues, getSelectableOptionNames, isOptionValueAvailable, selectVariantForOption } from "../../src/commerce/catalog/variant-selection.ts";

const variants: ProductVariant[] = [
  { id: "f-gold", sku: "FG", supplierSku: "FG", title: "Fine / Gold", options: { "Nib Size": "Fine", Trim: "Gold" }, price: 20, currency: "USD", available: true, imageId: "one" },
  { id: "f-silver", sku: "FS", supplierSku: "FS", title: "Fine / Silver", options: { "Nib Size": "Fine", Trim: "Silver" }, price: 20, currency: "USD", available: false, imageId: "one" },
  { id: "m-gold", sku: "MG", supplierSku: "MG", title: "Medium / Gold", options: { "Nib Size": "Medium", Trim: "Gold" }, price: 22, currency: "USD", available: true, imageId: "one" },
  { id: "m-silver", sku: "MS", supplierSku: "MS", title: "Medium / Silver", options: { "Nib Size": "Medium", Trim: "Silver" }, price: 22, currency: "USD", available: true, imageId: "one" },
];

test("derives stable option axes and values from real variant data", () => {
  assert.deepEqual(getOptionNames(variants), ["Nib Size", "Trim"]);
  assert.deepEqual(getOptionValues(variants, "Trim"), ["Gold", "Silver"]);
  assert.deepEqual(getSelectableOptionNames(variants), ["Nib Size", "Trim"]);
  assert.deepEqual(getSelectableOptionNames(variants.map((variant) => ({ ...variant, options: { ...variant.options, Color: "Pink" } }))), ["Nib Size", "Trim"]);
});

test("selects an available multi-axis variant while preserving the other option", () => {
  assert.equal(selectVariantForOption(variants, variants[0], "Trim", "Silver")?.id, "m-silver");
  assert.equal(selectVariantForOption(variants, variants[3], "Nib Size", "Fine")?.id, "f-gold");
});

test("reports availability for an option value within the current combination", () => {
  assert.equal(isOptionValueAvailable(variants, variants[0], "Trim", "Silver"), true);
  assert.equal(isOptionValueAvailable(variants.slice(0, 2), variants[0], "Trim", "Silver"), false);
});
