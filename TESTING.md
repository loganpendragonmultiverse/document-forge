# Testing Document Forge

Use the environment in DEVELOPMENT.md. Never use customer documents, real signatures or personal information in fixtures or screenshots.

- npm run check checks formatting for the application modules, CSS, tests and workflow files.
- npm test checks page references, local asset availability, PDF headers, template counts and the absence of hosted billing and analytics references.
- npm run browser runs Chromium against an ephemeral loopback server. It exercises the sample PDF, a saved template, invoice arithmetic, batch output, mobile template lookup and request boundaries. Set DEMO_URL to the published base URL with a trailing slash to repeat the checks after deployment.
- npm run build creates a compressed release under dist on Linux. Run sha256sum -c SHA256SUMS there to verify it.

For changes to page tools, check the result in an independent reader. Try a rotated scan, a two-page form and an image-only PDF. Confirm page order, orientation, text selection and file size where applicable. For field changes, check the last line of long entries, non-ASCII names and undo after a zoom. For signatures, inspect the downloaded result at high zoom. Review a narrow touch layout and keyboard navigation.

The automated suite samples workflows. It cannot certify every form, guarantee OCR quality or establish physical-device compatibility.


## Form packets and comparison

The browser test generates a local fillable PDF, checks duplicate names, rejects malformed rows, resumes from a receipt and compares changed field values at desktop and narrow width. Run node tests/packets.mjs for CSV and amount boundaries.
