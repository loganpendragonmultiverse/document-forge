# Development

Use Node.js 24, npm and a Linux shell for development. Run npm ci, then npx playwright install --with-deps chromium. Serve site as described in the README. The browser reads these files directly.

- site/app.mjs coordinates the editor. Keep PDF.js and its matching worker together. Check font licensing and field appearance when changing a renderer.
- site/template-files.mjs maps public form keys to suggested download names. Files on disk use the key followed by .pdf. The 603 keys include two additional year variants and meeting minutes alongside the 600 standard forms.
- site/smart-catalog.mjs contains the calculation templates. site/smart.mjs renders them and site/builder.mjs saves custom designs. Keep labels separate from answers.
- site/make.mjs and site/business.mjs handle generation and local layouts. Preserve explicit save and erase controls. Avoid persistent storage of document contents.
- forms contains supporting definitions and provenance for earlier sets. The site directory contains the complete runnable distribution. The historical definitions cover only part of the library. The optional Python layout helpers for the grouped forms use ReportLab and Beautiful Soup. They are unnecessary to run the app.

Run npm run check, npm test, npm run browser and npm run build before a release. Keep version and changelog aligned. Publish the verified tag archive and SHA256SUMS. GitHub Pages publishes only site from main. Check its revision marker against the deployment commit. Changes go through pull requests and maintainer review.


## Form packets and comparison

The Packets page runs locally with PDF-lib and PDF.js. Comparison combines interactive field values and widget positions with page render fingerprints at 1200 pixels. It does not authenticate signatures or detect every subpixel variation. Use unsigned templates with Latin text. Large packets stay in memory until you leave the page.

## 5.1.0 verification

Open Packets in the editor, choose an unsigned text form and a CSV with unique headers, and preview rows before generating. Receipts track generation and contain filenames and fingerprints. Save each file before retaining a receipt. Render comparisons do not authenticate signatures or detect every subpixel change.
