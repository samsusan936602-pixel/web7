import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const SHOPIFY_HEADERS = [
  "Handle", "Title", "Body (HTML)", "Vendor", "Product Category", "Type", "Tags", "Published",
  "Option1 Name", "Option1 Value", "Option2 Name", "Option2 Value", "Option3 Name", "Option3 Value",
  "Variant SKU", "Variant Grams", "Variant Inventory Tracker", "Variant Inventory Qty", "Variant Inventory Policy",
  "Variant Fulfillment Service", "Variant Price", "Variant Compare At Price", "Variant Requires Shipping", "Variant Taxable",
  "Variant Barcode", "Image Src", "Image Position", "Image Alt Text", "Variant Image", "Status",
];

function escapeHtml(value) { return String(value).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#39;"); }
function csvCell(value) { const text = value == null ? "" : String(value); return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text; }
function blankRow() { return Object.fromEntries(SHOPIFY_HEADERS.map((header) => [header, ""])); }

export function buildShopifyCsv(products) {
  const rows = [];
  const blockers = [];
  for (const product of products) {
    const options = [...new Set(product.variants.flatMap((variant) => Object.keys(variant.options)))].slice(0, 3);
    const imageById = new Map(product.images.map((image) => [image.id, image]));
    for (const [index, variant] of product.variants.entries()) {
      const row = blankRow();
      Object.assign(row, {
        Handle: product.handle, Title: index === 0 ? product.title : "", "Body (HTML)": index === 0 ? `<p>${escapeHtml(product.description)}</p>` : "",
        Vendor: index === 0 ? product.vendor : "", "Product Category": "", Type: index === 0 ? product.category : "",
        Tags: index === 0 ? [...new Set([...product.tags, product.category])].join(", ") : "", Published: "FALSE", "Variant SKU": variant.sku,
        "Variant Grams": variant.weightGrams ?? "", "Variant Inventory Tracker": "shopify", "Variant Inventory Qty": variant.available ? "1" : "0",
        "Variant Inventory Policy": "deny", "Variant Fulfillment Service": "manual", "Variant Price": variant.price.toFixed(2),
        "Variant Compare At Price": variant.compareAtPrice == null ? "" : variant.compareAtPrice.toFixed(2), "Variant Requires Shipping": "TRUE",
        "Variant Taxable": "TRUE", "Variant Barcode": variant.barcode ?? "", Status: "draft",
      });
      options.forEach((name, optionIndex) => { row[`Option${optionIndex + 1} Name`] = name; row[`Option${optionIndex + 1} Value`] = variant.options[name] ?? ""; });
      if (index === 0) {
        const image = product.images[0];
        row["Image Src"] = image.sourceUrl; row["Image Position"] = "1"; row["Image Alt Text"] = image.alt;
      }
      const variantImage = imageById.get(variant.imageId);
      if (variantImage) row["Variant Image"] = variantImage.sourceUrl;
      rows.push(row);
    }
    product.images.slice(1).forEach((image, imageIndex) => {
      const row = blankRow();
      Object.assign(row, { Handle: product.handle, Published: "FALSE", "Image Src": image.sourceUrl, "Image Position": String(imageIndex + 2), "Image Alt Text": image.alt, Status: "draft" });
      rows.push(row);
    });
    blockers.push(`${product.handle}: merchant approval is required before Shopify import or publication; this file creates draft/unpublished records only.`);
  }
  const csv = `${SHOPIFY_HEADERS.join(",")}\r\n${rows.map((row) => SHOPIFY_HEADERS.map((header) => csvCell(row[header])).join(",")).join("\r\n")}\r\n`;
  return { rows, blockers, csv };
}

async function main() {
  const root = process.cwd();
  const catalog = JSON.parse(await readFile(path.join(root, "data/catalog/normalized/products.json"), "utf8"));
  const { csv, blockers } = buildShopifyCsv(catalog);
  await mkdir(path.join(root, "output"), { recursive: true });
  await writeFile(path.join(root, "output/shopify-products.csv"), csv, "utf8");
  await writeFile(path.join(root, "output/shopify-products.review-blockers.txt"), `${blockers.join("\n")}\n`, "utf8");
  console.log(`Generated Shopify draft products=${catalog.length} blockers=${blockers.length}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch((error) => { console.error(error); process.exitCode = 1; });
