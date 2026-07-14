import { compareCodeUnits } from "./candidate-store.mjs";
import { assertPlainData } from "./plain-data.mjs";

const SKU_PATTERN = /^[A-Z0-9][A-Z0-9._/-]{1,127}$/;
const GENERIC_SKUS = new Set(["N/A", "NA", "NONE", "UNKNOWN", "SKU"]);

function own(value, field) {
  return value && typeof value === "object" && Object.hasOwn(value, field) ? value[field] : undefined;
}

function normalizedVendor(value) {
  if (typeof value !== "string") return null;
  const normalized = value.normalize("NFKC").trim().toLowerCase();
  return normalized || null;
}

function normalizedSku(value) {
  if (typeof value !== "string") return null;
  const normalized = value.normalize("NFKC").trim().toUpperCase();
  if (GENERIC_SKUS.has(normalized) || !SKU_PATTERN.test(normalized)) return null;
  return normalized;
}

function compareMembers(left, right) {
  return compareCodeUnits(left.source, right.source)
    || compareCodeUnits(left.id, right.id)
    || compareCodeUnits(left.revision, right.revision);
}

export function buildDuplicateGroups(records) {
  if (!Array.isArray(records)) throw new TypeError("duplicate records must be an array");
  assertPlainData(records, "duplicate records", { maxDepth: 64, maxNodes: 5_000_000 });
  const byKey = new Map();

  for (const record of records) {
    const source = own(record, "source");
    const id = own(record, "id");
    const revision = own(record, "revision");
    const candidate = own(record, "candidate");
    const product = own(candidate, "product");
    const vendor = normalizedVendor(own(product, "vendor"));
    if ([source, id, revision].some((value) => typeof value !== "string") || !vendor) continue;

    const skus = new Set();
    const productSku = normalizedSku(own(product, "sku"));
    if (productSku) skus.add(productSku);
    const variants = own(product, "variants");
    if (Array.isArray(variants)) {
      for (const variant of variants) {
        const sku = normalizedSku(own(variant, "supplierSku"));
        if (sku) skus.add(sku);
      }
    }

    const member = { source, id, revision };
    for (const sku of skus) {
      const key = `${vendor}\u0000${sku}`;
      if (!byKey.has(key)) byKey.set(key, new Map());
      byKey.get(key).set(JSON.stringify([source, id, revision]), member);
    }
  }

  const groups = [];
  for (const [key, indexedMembers] of byKey) {
    const members = [...indexedMembers.values()].sort(compareMembers);
    if (new Set(members.map(({ source }) => source)).size < 2) continue;
    groups.push({ key, members });
  }
  groups.sort((left, right) => compareCodeUnits(left.key, right.key));
  return { schemaVersion: 1, groups };
}
