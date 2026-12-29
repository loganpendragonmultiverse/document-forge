import assert from "node:assert/strict";
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { templateFiles } from "../site/template-files.mjs";
import { catalog } from "../site/smart-catalog.mjs";
const pages = readdirSync("site").filter((f) => f.endsWith(".html"));
const missing = new Set();
const base = "https://local.invalid/document-forge/";
for (const f of pages) {
  const html = readFileSync("site/" + f, "utf8");
  assert(
    !/billing\.php|account\.html|pro\.html|stripe|googletagmanager|google-analytics|lab-feedback|document-forge\.loganpendragonforge/i.test(
      html,
    ),
    f,
  );
  for (const [, attr, value] of html.matchAll(
    /\b(src|href)=["']([^"']+)["']/gi,
  )) {
    const u = new URL(value, base + f);
    if (u.origin !== new URL(base).origin) {
      assert.equal(attr, "href", f + " loads " + value);
      continue;
    }
    if (
      !u.pathname.startsWith("/document-forge/") ||
      !existsSync("site/" + u.pathname.slice("/document-forge/".length))
    )
      missing.add(value);
  }
}
console.log(
  pages.length,
  "pages,",
  templateFiles.size,
  "forms,",
  catalog.length,
  "Smart Templates",
);
assert.deepEqual([...missing], []);
assert.equal(templateFiles.size, 603);
assert.equal(new Set(catalog.map((t) => t.key)).size, 400);
for (const [key] of templateFiles) {
  const bytes = readFileSync("site/assets/templates/" + key + ".pdf");
  assert.equal(bytes.subarray(0, 5).toString(), "%PDF-", key);
}
assert.equal(
  readFileSync(".github/CODEOWNERS", "utf8").trim(),
  "* @LoganPendragonmulti",
);

// Every variant picker should be able to open all siblings of the same form.
const library = readFileSync("site/templates.html", "utf8");
const variants = Array.from(
  library.matchAll(/<li [^>]*data-bundle="[^"]+"[^>]*>\s*<a href="([^"]+)"/g),
  (m) => m[1],
);
assert.ok(variants.length > 0);
assert.deepEqual(
  variants.filter((path) => !/^template-[a-z0-9-]+\.html$/.test(path)),
  [],
);
