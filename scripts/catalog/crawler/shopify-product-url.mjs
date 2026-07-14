export function decodeSafeProductHandle(encoded) {
  if (typeof encoded !== "string" || !encoded || encoded.includes("/") || encoded.includes("\\")) return null;
  let value = encoded;
  for (let depth = 0; depth < 8; depth += 1) {
    let decoded;
    try { decoded = decodeURIComponent(value); }
    catch { return null; }
    if (decoded === value) break;
    value = decoded;
  }
  if (!value || value === "." || value === ".." || /[/\\%?#\s\u0000-\u001f\u007f]/u.test(value)) return null;
  return value;
}
