import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";

const stylesheetPath = path.join(process.cwd(), "src/app/globals.css");

test("payment marks use compact divided slots instead of card tiles", async () => {
  const stylesheet = await readFile(stylesheetPath, "utf8");
  const paymentStart = stylesheet.indexOf(".payment-panel {");
  const paymentEnd = stylesheet.indexOf(".company-authorization", paymentStart);
  const paymentStyles = stylesheet.slice(paymentStart, paymentEnd);

  assert.notEqual(paymentStart, -1, "payment-panel styles must exist");
  assert.match(paymentStyles, /grid-template-columns: repeat\(5, minmax\(0, 1fr\)\)/);
  assert.match(paymentStyles, /\.payment-icon \{[\s\S]*min-height: 38px;/);
  assert.match(paymentStyles, /\.payment-icon \{[\s\S]*background: transparent;/);
  assert.match(paymentStyles, /\.payment-icon \+ \.payment-icon \{[\s\S]*border-left:/);
  assert.match(paymentStyles, /\.payment-icon svg \{[\s\S]*width: 32px;/);
  assert.doesNotMatch(paymentStyles, /min-height: 54px/);
  assert.doesNotMatch(paymentStyles, /border-radius: 8px/);
});
