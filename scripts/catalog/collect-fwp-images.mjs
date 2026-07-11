import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const retrievedAt = "2026-07-11";
const candidates = JSON.parse(await readFile("data/catalog/raw/ferris-wheel-press-candidates-2026-07-11.json", "utf8")).candidates
  .filter((product) => product.status === "approved" && product.category === "Desk Writing");

function inspect(buffer) {
  if (buffer.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10]))) return { mimeType: "image/png", extension: "png", width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) };
  if (buffer[0] === 0xff && buffer[1] === 0xd8) {
    let offset = 2;
    while (offset + 8 < buffer.length) {
      if (buffer[offset] !== 0xff) { offset++; continue; }
      const marker = buffer[offset + 1];
      if ([0xc0,0xc1,0xc2,0xc3,0xc5,0xc6,0xc7,0xc9,0xca,0xcb,0xcd,0xce,0xcf].includes(marker)) return { mimeType: "image/jpeg", extension: "jpg", height: buffer.readUInt16BE(offset + 5), width: buffer.readUInt16BE(offset + 7) };
      const length = buffer.readUInt16BE(offset + 2); if (length < 2) break; offset += 2 + length;
    }
  }
  throw new Error("unsupported or undecodable image");
}

const products = [];
for (const product of candidates) {
  const response = await fetch(`${product.url}.js`);
  if (!response.ok) throw new Error(`${product.handle}: product JSON HTTP ${response.status}`);
  const official = await response.json();
  const images = [];
  for (const source of official.images) {
    if (images.length >= 5) break;
    const sourceUrl = source.startsWith("//") ? `https:${source}` : source;
    let imageResponse;
    let buffer;
    try {
      imageResponse = await fetch(sourceUrl, { signal: AbortSignal.timeout(15000) });
      if (!imageResponse.ok) continue;
      buffer = Buffer.from(await imageResponse.arrayBuffer());
    } catch { continue; }
    let decoded;
    try { decoded = inspect(buffer); } catch { continue; }
    if (Math.max(decoded.width, decoded.height) < 1600) continue;
    const position = String(images.length + 1).padStart(2, "0");
    const localPath = `public/products/${product.handle}/${position}-official-product-view.${decoded.extension}`;
    await mkdir(path.dirname(localPath), { recursive: true });
    await writeFile(localPath, buffer);
    images.push({
      localPath,
      sourceProductUrl: product.url,
      sourceUrl,
      assetPortalUrl: product.assetFolder,
      rightsBasis: "supplier-authorized",
      rightsEvidencePath: "docs/catalog/rights-evidence/ferris-wheel-press-2026-07-11.md",
      retrievedAt,
      width: decoded.width,
      height: decoded.height,
      mimeType: decoded.mimeType,
      sha256: createHash("sha256").update(buffer).digest("hex"),
      alt: `${product.title}, official product view ${images.length + 1}.`,
      visualReview: "pending",
    });
  }
  products.push({ handle: product.handle, title: product.title, status: images.length >= 3 ? "inspection-ready" : "blocked", blockReason: images.length >= 3 ? null : "Fewer than three public official assets meet the 1600 px gate.", images });
}

await writeFile("data/catalog/raw/fwp-image-inspection-manifest-2026-07-11.json", `${JSON.stringify({ scope: "Task 3 inspection and local draft preview only; no Shopify import or publication", retrievedAt, products }, null, 2)}\n`);
console.log(products.map((product) => `${product.handle}: ${product.images.length}`).join("\n"));
