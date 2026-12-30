import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, resolve } from "node:path";
import assert from "node:assert/strict";
const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, "http://localhost");
    const file = resolve(
      "." + url.pathname + (url.pathname.endsWith("/") ? "index.html" : ""),
    );
    if (!file.startsWith(resolve("site") + "/")) throw Error();
    const data = await readFile(file);
    res.setHeader(
      "Content-Type",
      {
        ".js": "text/javascript",
        ".mjs": "text/javascript",
        ".html": "text/html; charset=utf-8",
        ".css": "text/css",
        ".pdf": "application/pdf",
        ".wasm": "application/wasm",
        ".svg": "image/svg+xml",
      }[extname(file)] || "application/octet-stream",
    );
    res.end(data);
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise((done) => server.listen(0, "127.0.0.1", done));
const base =
  process.env.DEMO_URL ||
  "http://127.0.0.1:" + server.address().port + "/site/";
const browser = await chromium.launch();
try {
  const page = await browser.newPage({
    viewport: { width: 1260, height: 840 },
  });
  page.setDefaultTimeout(18000);
  const errors = [];
  page.on("pageerror", (e) => {
    console.error(e.message);
    errors.push(e.message);
  });
  page.on("response", (r) => {
    if (r.status() >= 400) errors.push(r.url());
  });
  page.on("dialog", (d) => d.accept());
  await page.route("**/*", (r) => {
    const u = r.request().url();
    if (
      (u.startsWith(base) && r.request().method() === "GET") ||
      /^(blob|data):/.test(u)
    )
      return r.continue();
    errors.push(u);
    return r.abort();
  });
  const go = (path) => page.goto(base + path);
  await go("packets.html");
  const example = async (value) =>
    Buffer.from(
      await page.evaluate(async (v) => {
        const pdf = await PDFLib.PDFDocument.create();
        const field = pdf.getForm().createTextField("Customer");
        field.setText(v);
        field.addToPage(pdf.addPage(), {
          x: 12,
          y: 14,
          width: 160,
          height: 24,
        });
        return Array.from(await pdf.save());
      }, value),
    );
  const original = {
    name: "blank.pdf",
    mimeType: "application/pdf",
    buffer: await example("Before"),
  };
  await page.setInputFiles("#form", original);
  await page.setInputFiles("#data", {
    name: "people.csv",
    mimeType: "text/csv",
    buffer: Buffer.from("Customer\nAvery\n,extra\nAvery"),
  });
  await page.click("#load");
  await page.click("#review");
  await page.click("#make");
  await page.waitForFunction(
    () => document.querySelectorAll("#rows a").length === 2,
  );
  assert.match(await page.locator("#rows").innerText(), /Column count/);
  assert.notEqual(
    ...(await page
      .locator("#rows a")
      .evaluateAll((xs) => xs.map((x) => x.download))),
  );
  const [proof] = await Promise.all([
    page.waitForEvent("download"),
    page.click("#receipt"),
  ]);
  await page.setInputFiles("#prior", {
    name: "receipt.json",
    mimeType: "application/json",
    buffer: await readFile(await proof.path()),
  });
  await page.click("#load");
  await page.click("#review");
  await page.waitForFunction(() =>
    document.querySelector("#rows").innerText.includes("Already generated"),
  );
  await page.setInputFiles("#before", original);
  await page.setInputFiles("#after", {
    ...original,
    buffer: await example("After"),
  });
  await page.click("#compare");
  await page.waitForFunction(() =>
    document.querySelector("#changes").innerText.includes("Value changed"),
  );
  await page.setViewportSize({ width: 390, height: 844 });
  assert(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  await page.setViewportSize({ width: 1260, height: 840 });
  await go("");
  await page.click("#demo");
  await page.locator("#fields input").first().fill("Avery");
  await page.keyboard.press("Tab");
  await page.click("#download");
  await page.click("#confirm-download");
  await page.waitForSelector('#save-copy[href^="blob:"]');
  console.log("Sample field and PDF export passed");
  await go("?smart=builder#workspace");
  await page.fill("#design input[name=title]", "Volunteer mileage");
  await page.selectOption("#design select[name=mode]", "d");
  await page.click("#save-design");
  await page.reload();
  await page.waitForSelector("#my-designs");
  assert.equal(await page.locator("#my-designs option").count(), 2);
  await page.selectOption("#my-designs", { index: 1 });
  assert.equal(
    await page.inputValue("#design input[name=title]"),
    "Volunteer mileage",
  );
  console.log("Custom design persisted");
  await go("make-invoice.html");
  for (const [id, value] of Object.entries({
    issuer: "North Studio",
    customer: "Avery",
    docno: "DF-10",
    currency: "USD",
    batch: "Avery\nMorgan",
  }))
    await page.fill("#" + id, value);
  for (const [i, v] of ["Proofs", "2", "18.75"].entries())
    await page.locator("#rows input").nth(i).fill(v);
  assert.match(await page.innerText("#total"), /37\.50/);
  await page.click("#saveprofile");
  await page.fill("#issuer", "");
  await page.click("#loadprofile");
  assert.equal(await page.inputValue("#issuer"), "North Studio");
  const [dl] = await Promise.all([
    page.waitForEvent("download"),
    page.click("#generate"),
  ]);
  const bytes = await readFile(await dl.path());
  assert.equal(bytes.subarray(0, 5).toString(), "%PDF-");
  assert.equal(
    await page.evaluate(
      async (b) =>
        (await PDFLib.PDFDocument.load(Uint8Array.from(b))).getPageCount(),
      Array.from(bytes),
    ),
    2,
  );
  console.log("Saved layout, invoice math and two-recipient PDF passed");
  await page.setViewportSize({ width: 390, height: 844 });
  for (const path of [
    "",
    "templates.html",
    "guides.html",
    "generators.html",
    "tools.html",
    "smart-templates.html",
  ]) {
    await go(path);
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
      path,
    );
    if (path === "templates.html") {
      await page.fill("#q45", "rent receipt");
      await page
        .locator('#guided45 a[href*="rent-receipt-template"]')
        .first()
        .waitFor();
    }
  }
  assert.deepEqual(errors, []);
  console.log("Mobile layout, template search and request boundaries passed");
} finally {
  await browser.close();
  server.close();
}
