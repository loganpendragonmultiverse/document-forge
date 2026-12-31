# Document Forge

Fill out a PDF, sign a copy or make a new document from a template. The editor runs in your browser. You can work with the sample before opening any of your own paperwork.

[Open Document Forge](https://loganpendragonmultiverse.github.io/document-forge/) · [Download v5.1.0](https://github.com/loganpendragonmultiverse/document-forge/releases/tag/v5.1.0)

## 5.1.0 · Local PDF packets and revision comparison

Map CSV columns to form fields, validate dates and amounts, attach PDFs in order and resume generation with a local receipt. Compare completed PDFs by field value, widget location and rendered page. Open the affected page from either copy.

Open Packets in the editor, choose an unsigned text form and a CSV with unique headers, and preview rows before generating.

Receipts track generation and contain filenames and fingerprints. Save each file before retaining a receipt. Render comparisons do not authenticate signatures or detect every subpixel change.

## Quick start

1. Choose **Practice with a sample PDF**. Enter a fictional name in the first field.
2. Use the signature tool to place a visible mark. Move it into place and review each page.
3. Choose Download, prepare the PDF and save the copy. Open the download in a second reader before sharing it.

For recurring invoices, open **Create**, choose Invoice and enter the issuer, customer and a line item. Two units at 18.75 should total 37.50. Business settings let you add a logo, save a layout or supply one recipient per line for a batch.

## Features

- Fill PDF fields, add text and visible signatures, undo edits, save local recovery files and export a flattened copy.
- Browse 600 standard forms and 400 Smart Templates. Build a reusable form with your own labels and calculations.
- Prepare invoices, estimates, receipts, timesheets and expense reports. Keep up to ten layouts per generator in the browser.
- Organize pages, combine scans and use the 16 PDF tools, including English text recognition. The language data and workers are bundled.

## Installation

Use a current Chromium browser with JavaScript enabled. For a local copy, unpack the release, open a terminal in the extracted directory and run the following with Python 3.

~~~sh
python3 -m http.server 8000 --bind 127.0.0.1 --directory site
~~~

Visit http://127.0.0.1:8000/ in the same browser. Opening the HTML directly from disk will block modules and workers. To host it yourself, serve the contents of site over HTTPS with JavaScript MIME types for .mjs and application/wasm for .wasm. A dedicated origin keeps browser storage separate from your other applications.

## Privacy

The app processes paperwork locally. It has no sign-in, payment service, analytics or document upload endpoint. Your host receives ordinary requests for pages, templates, scripts, fonts and language data. URLs can identify a template. External links lead to other services.

Favorites, recent choices, saved business layouts and custom designs can persist in this browser profile. Other people using that profile may see them. Keep drafts and reusable invoices private. Clear site data to remove local settings, and separately remove any downloaded files you no longer need.

## Limitations

Visible signatures do not certify identity. Editing can invalidate existing signatures. Use unsigned, unlocked copies. Check flattened fields, page placement and recognized text before sending. Large files can exhaust browser memory. The English reader works best on upright printed pages. Check editions and filing instructions with the issuing agency. Recipient copies have specific uses. The project does not file forms for you.

## Development and support

Version 5.0.0 is the first open-source edition. The hosted Lab has retired. Fixes and improvements are reviewed as time allows. See [development](DEVELOPMENT.md), [tests](TESTING.md) and [changes](CHANGELOG.md). Use fictional examples in issues. Send focused pull requests with tests following [the contribution guide](CONTRIBUTING.md). Report security problems privately using [the security policy](SECURITY.md).

## License

Original code and forms are available under the [MIT license](LICENSE). See [third-party notices](THIRD-PARTY.md) for libraries, fonts, language data and government forms.


## Form packets and comparison

Open Packets to fill text fields from a CSV, apply ISO dates and US dollar formatting, and attach PDFs in the displayed order. Save each generated PDF before downloading a receipt. Reimport the receipt to skip unchanged successful rows. The receipt tracks generation, not whether your browser saved a download. Treat receipts and exported mappings as private files.
