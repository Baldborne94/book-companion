import test from "node:test";
import assert from "node:assert/strict";
import JSZip from "jszip";
import { chromium } from "playwright-core";
import { preview } from "vite";

async function makeBook(title, missingIndex) {
  const zip = new JSZip();
  zip.file("mimetype", "application/epub+zip");
  zip.file("META-INF/container.xml", `
    <container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
      <rootfiles><rootfile full-path="book.opf" media-type="application/oebps-package+xml"/></rootfiles>
    </container>`);
  zip.file("book.opf", `
    <package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="id">
      <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
        <dc:identifier id="id">${title}</dc:identifier>
        <dc:title>${title}</dc:title><dc:language>it</dc:language>
      </metadata>
      <manifest>
        <item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>
        <item id="chapter" href="chapter.xhtml" media-type="application/xhtml+xml"/>
      </manifest>
      <spine><itemref idref="chapter"/></spine>
    </package>`);
  const html = '<html xmlns="http://www.w3.org/1999/xhtml"><head><title>Test</title></head><body>';
  zip.file("chapter.xhtml", html + "<p>Test</p></body></html>");
  if (!missingIndex) {
    zip.file("nav.xhtml", html + `
      <nav xmlns:epub="http://www.idpf.org/2007/ops" epub:type="toc">
        <ol><li><a href="chapter.xhtml">Test</a></li></ol>
      </nav></body></html>`);
  }
  return {
    name: missingIndex ? "first.epub" : "second.epub",
    mimeType: "application/epub+zip",
    buffer: await zip.generateAsync({ type: "nodebuffer" }),
  };
}

// npm run build && node --test test/import-epub.test.mjs
test("Un indice mancante non blocca il libro successivo", async (t) => {
  const server = await preview({ preview: { host: "127.0.0.1", port: 0 } });
  t.after(() => server.httpServer.close());
  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || "msedge" });
  t.after(() => browser.close());
  const page = await browser.newPage({ serviceWorkers: "block" });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`http://127.0.0.1:${server.httpServer.address().port}`, { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: "Libreria", exact: true }).first().click();
  await page.locator('input[type=file][accept*=".epub"]').first().setInputFiles([
    await makeBook("Indice mancante", true),
    await makeBook("Volume successivo", false),
  ]);
  for (const title of ["Indice mancante", "Volume successivo"]) {
    await page.getByText(title, { exact: true }).first().waitFor({ timeout: 5000 });
  }
  assert.deepEqual(errors, []);
});
