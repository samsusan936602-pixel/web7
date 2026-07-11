import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

export async function collectCandidateMetadata(products, { fetchImpl = fetch, outputPath = "data/catalog/raw/fwp-image-collection-candidates-2026-07-11.json" } = {}) {
  const results = [];
  for (const product of products) {
    try {
      const response = await fetchImpl(`${product.url}.js`);
      if (!response.ok) throw new Error(`HTTP ${response.status ?? "error"}`);
      const official = await response.json();
      results.push({
        handle: product.handle,
        sourceProductUrl: product.url,
        approvedAssetPortalUrl: product.assetFolder,
        status: "discovered-unreviewed",
        assets: (official.images ?? []).map((sourceUrl) => ({
          sourceUrl: sourceUrl.startsWith("//") ? `https:${sourceUrl}` : sourceUrl,
          rightsStatus: "unreviewed-not-approved",
          note: "Discovery only. Product-page CDN coverage is not established by the current portal-specific rights evidence.",
        })),
      });
    } catch (error) {
      results.push({ handle: product.handle, sourceProductUrl: product.url, approvedAssetPortalUrl: product.assetFolder, status: "fetch-failed", error: error.message, assets: [] });
    }
  }
  const document = { scope: "Discovery candidate metadata only; never an accepted/reviewed asset manifest", generatedAt: "2026-07-11", products: results };
  await writeFile(outputPath, `${JSON.stringify(document, null, 2)}\n`);
  return document;
}

async function main() {
  const raw = JSON.parse(await readFile("data/catalog/raw/ferris-wheel-press-candidates-2026-07-11.json", "utf8"));
  const products = raw.candidates.filter((product) => product.status === "approved" && product.category === "Desk Writing");
  const result = await collectCandidateMetadata(products);
  for (const product of result.products) console.log(`${product.handle}: ${product.status} assets=${product.assets.length}`);
  if (result.products.some((product) => product.status === "fetch-failed")) process.exitCode = 1;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
