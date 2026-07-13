const DEFAULT_MAX_DEPTH = 32;
const DEFAULT_MAX_NODES = 4096;

export function assertPlainData(value, label = "value", { maxDepth = DEFAULT_MAX_DEPTH, maxNodes = DEFAULT_MAX_NODES } = {}) {
  let nodes = 0;
  const active = new WeakSet();

  function visit(current, pointer, depth) {
    if (++nodes > maxNodes) throw new TypeError(`${label} plain-data preflight exceeds the node limit`);
    if (depth > maxDepth) throw new TypeError(`${label} plain-data preflight exceeds the depth limit`);
    if (current === null || typeof current === "string" || typeof current === "boolean") return;
    if (typeof current === "number") {
      if (!Number.isFinite(current)) throw new TypeError(`${label}${pointer} must contain only finite JSON numbers`);
      return;
    }
    if (typeof current !== "object") throw new TypeError(`${label}${pointer} must contain only plain JSON data`);
    if (active.has(current)) throw new TypeError(`${label}${pointer} must not contain cycles`);
    const array = Array.isArray(current);
    const prototype = Object.getPrototypeOf(current);
    if (array ? prototype !== Array.prototype : ![Object.prototype, null].includes(prototype)) {
      throw new TypeError(`${label}${pointer} must contain only plain records and arrays`);
    }
    active.add(current);
    try {
      const descriptors = Object.getOwnPropertyDescriptors(current);
      const keys = Reflect.ownKeys(descriptors);
      let indexes = 0;
      for (const key of keys) {
        if (typeof key !== "string") throw new TypeError(`${label}${pointer} must not contain symbol properties`);
        const descriptor = descriptors[key];
        if (array && key === "length") {
          if (!("value" in descriptor)) throw new TypeError(`${label}${pointer}.length must be an own data property`);
          continue;
        }
        const isIndex = array && /^(0|[1-9]\d*)$/.test(key) && Number(key) < current.length;
        if ((array && !isIndex) || !descriptor.enumerable || !("value" in descriptor)) {
          throw new TypeError(`${label}${pointer}/${key} must be an enumerable own data property`);
        }
        if (array) indexes++;
        visit(descriptor.value, `${pointer}/${key}`, depth + 1);
      }
      if (array && indexes !== current.length) throw new TypeError(`${label}${pointer} must not be a sparse array`);
    } finally {
      active.delete(current);
    }
  }

  visit(value, "", 0);
}
