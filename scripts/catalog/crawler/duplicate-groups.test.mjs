import assert from "node:assert/strict";
import test from "node:test";

import { buildDuplicateGroups } from "./duplicate-groups.mjs";

function record(source, id, vendor, sku, { variants = [], revisionCharacter = id[0] } = {}) {
  return {
    source,
    id,
    revision: revisionCharacter.repeat(64),
    candidate: {
      product: {
        title: `Original ${id}`,
        vendor,
        sku,
        variants,
      },
    },
  };
}

test("groups only exact normalized vendor and SKU across sources without mutation", () => {
  const records = [
    record("atlas-stationers", "a", "LAMY", "L17EF"),
    record("truphae", "b", " lamy ", "l17ef"),
    record("atlas-stationers", "c", "LAMY", "OTHER"),
  ];
  const before = structuredClone(records);

  assert.deepEqual(buildDuplicateGroups(records).groups, [{
    key: "lamy\u0000L17EF",
    members: [
      { source: "atlas-stationers", id: "a", revision: "a".repeat(64) },
      { source: "truphae", id: "b", revision: "b".repeat(64) },
    ],
  }]);
  assert.deepEqual(records, before);
  assert.equal(records[0].candidate.product.title, "Original a");
});

test("uses exact NFKC normalization and accepts exact variant supplier SKUs", () => {
  const records = [
    record("atlas-stationers", "a", "ＬＡＭＹ", null, {
      variants: [{ supplierSku: " Ｌ１７ＥＦ " }],
    }),
    record("truphae", "b", "lamy", "OTHER", {
      variants: [{ supplierSku: "l17ef" }],
    }),
  ];

  assert.deepEqual(buildDuplicateGroups(records), {
    schemaVersion: 1,
    groups: [{
      key: "lamy\u0000L17EF",
      members: [
        { source: "atlas-stationers", id: "a", revision: "a".repeat(64) },
        { source: "truphae", id: "b", revision: "b".repeat(64) },
      ],
    }],
  });
});

test("excludes empty, generic, and syntactically invalid SKUs", () => {
  const excluded = [null, "", " ", "N/A", "NA", "NONE", "UNKNOWN", "SKU", "A", "-BAD", "A B", "A+BAD"];
  for (const [index, sku] of excluded.entries()) {
    const records = [
      record("atlas-stationers", `a${index}`, "LAMY", sku, { revisionCharacter: "a" }),
      record("truphae", `b${index}`, "lamy", sku, { revisionCharacter: "b" }),
    ];
    assert.deepEqual(buildDuplicateGroups(records).groups, [], `excluded SKU ${JSON.stringify(sku)}`);
  }
  const tooLong = `A${"B".repeat(128)}`;
  assert.deepEqual(buildDuplicateGroups([
    record("atlas-stationers", "long-a", "LAMY", tooLong, { revisionCharacter: "a" }),
    record("truphae", "long-b", "LAMY", tooLong, { revisionCharacter: "b" }),
  ]).groups, []);
});

test("requires at least two distinct sources and exact normalized vendors", () => {
  const records = [
    record("atlas-stationers", "a", "LAMY", "L17EF"),
    record("atlas-stationers", "b", " lamy ", "l17ef"),
    record("truphae", "c", "Pilot", "L17EF"),
  ];

  assert.deepEqual(buildDuplicateGroups(records).groups, []);
});

test("rejects inherited and accessor-bearing input without invoking accessors", () => {
  let arrayInvoked = 0;
  const accessorArray = [];
  Object.defineProperty(accessorArray, "0", {
    enumerable: true,
    get() { arrayInvoked++; return record("atlas-stationers", "a", "LAMY", "L17EF"); },
  });
  accessorArray.length = 1;
  assert.throws(() => buildDuplicateGroups(accessorArray), /plain|own|data|accessor/i);
  assert.equal(arrayInvoked, 0);

  const inherited = Object.create({ source: "atlas-stationers" });
  Object.assign(inherited, {
    id: "a",
    revision: "a".repeat(64),
    candidate: { product: { vendor: "LAMY", sku: "L17EF", variants: [] } },
  });
  assert.throws(() => buildDuplicateGroups([inherited]), /plain|own|record/i);

  let invoked = 0;
  const accessor = record("truphae", "b", "LAMY", "L17EF");
  Object.defineProperty(accessor.candidate.product, "sku", {
    enumerable: true,
    get() { invoked++; return "L17EF"; },
  });
  assert.throws(() => buildDuplicateGroups([accessor]), /plain|own|data|accessor/i);
  assert.equal(invoked, 0);
});

test("orders group keys and member references by Unicode code units", () => {
  const records = [
    record("ä-source", "b", "Äther", "SKU-2", { revisionCharacter: "d" }),
    record("z-source", "b", "Zeta", "SKU-1", { revisionCharacter: "b" }),
    record("a-source", "a", "Zeta", "SKU-1", { revisionCharacter: "a" }),
    record("other", "a", "Äther", "SKU-2", { revisionCharacter: "c" }),
  ];

  assert.deepEqual(buildDuplicateGroups(records).groups, [
    {
      key: "zeta\u0000SKU-1",
      members: [
        { source: "a-source", id: "a", revision: "a".repeat(64) },
        { source: "z-source", id: "b", revision: "b".repeat(64) },
      ],
    },
    {
      key: "äther\u0000SKU-2",
      members: [
        { source: "other", id: "a", revision: "c".repeat(64) },
        { source: "ä-source", id: "b", revision: "d".repeat(64) },
      ],
    },
  ]);
});
