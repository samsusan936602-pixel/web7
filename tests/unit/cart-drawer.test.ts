import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";

const drawerPath = path.join(process.cwd(), "src/components/cart-drawer.tsx");

async function drawerSource() {
  try {
    return await readFile(drawerPath, "utf8");
  } catch (error) {
    assert.fail(`${drawerPath} must exist: ${String(error)}`);
  }
}

test("the aria-live announcement is rendered even when the cart drawer is closed", async () => {
  const source = await drawerSource();

  const announcementIndex = source.indexOf("data-cart-announcement");
  const guardIndex = source.indexOf("isOpen ? (");

  assert.notEqual(announcementIndex, -1, "the drawer must keep an aria-live announcement region");
  assert.notEqual(guardIndex, -1, "the drawer must guard against rendering the dialog when closed");
  assert.ok(
    announcementIndex < guardIndex,
    "the aria-live region must be declared before the closed-drawer early return so rejections are announced while the drawer is closed",
  );

  assert.match(source, /aria-live="polite"/);
});
