import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";

const routePath = path.join(process.cwd(), "src/app/products/local/[source]/[id]/page.tsx");
const componentPath = path.join(process.cwd(), "src/components/local-product-detail.tsx");

async function sourceAt(filePath: string) {
  try {
    return await readFile(filePath, "utf8");
  } catch (error) {
    assert.fail(`${filePath} must exist: ${String(error)}`);
  }
}

function renderedBody(source: string) {
  return source
    .split("\n")
    .filter((line) => !line.trim().startsWith("import "))
    .join("\n")
    .replaceAll("LocalPreviewProduct", "")
    .replaceAll("local-preview", "");
}

test("the local product route statically renders every generated product", async () => {
  const route = await sourceAt(routePath);

  assert.match(route, /generateStaticParams/);
  assert.match(route, /previewProducts\.map\(\(\{ source, id \}\) => \(\{ source, id \}\)\)/);
  assert.match(route, /notFound\(\)/);
  assert.match(route, /generateMetadata/);
  assert.match(route, /<LocalProductDetail product=\{product\} \/>/);
  assert.match(route, /product\.source === source && product\.id === id/);
});

test("the local product detail shows a gallery and factual fields with one default selection", async () => {
  const component = await sourceAt(componentPath);

  assert.match(component, /"use client"/);
  assert.match(component, /product\.images/);
  assert.match(component, /aria-label="Product gallery"/);
  assert.match(component, /formatPrice\(product\.price, product\.currency\)/);
  assert.match(component, /\{product\.vendor\}/);
  assert.match(component, /\{product\.category\}/);
  assert.match(component, /addVariant\(product\.localVariantId/);
  assert.match(component, /\{product\.inventoryLimit\}/);
  assert.match(component, /Add to bag/);
});

test("the local product detail renders local copy and verified detail rows", async () => {
  const component = await sourceAt(componentPath);

  assert.match(component, /getLocalProductDetailCopy\(product\)/);
  assert.match(component, /localProductCopy\.description/);
  assert.match(component, /localProductCopy\.details\.map/);
  assert.match(component, /detail\.label/);
  assert.match(component, /detail\.value/);
});

test("the local product detail never renders source links or prohibited wording", async () => {
  const route = await sourceAt(routePath);
  const component = await sourceAt(componentPath);

  for (const source of [route, component]) {
    assert.doesNotMatch(source, /sourceProductUrl/);
    assert.doesNotMatch(source, /target="_blank"/);
    assert.doesNotMatch(source, /fetch\s*\(|axios|XMLHttpRequest/);
    assert.doesNotMatch(renderedBody(source), /\bpreview\b|\btest\b|\bdemo\b/i);
  }
  assert.doesNotMatch(component, /supplier|variant picker|variant-picker/i);
});
