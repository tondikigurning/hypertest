import assert from "node:assert/strict";
import { test } from "node:test";
import PDFDocument from "pdfkit";
import sharp from "sharp";
import { compressEvidenceSlice } from "./report-pdf.mjs";

test("compresses a detailed opaque screenshot without resizing or losing fine detail", async () => {
  const svg = Buffer.from(`<svg width="800" height="400" xmlns="http://www.w3.org/2000/svg">
    <rect width="800" height="400" fill="white"/>
    <text x="20" y="40" font-size="20">Scenario 12345: evidence with small text</text>
    <path d="M0 80h800 M0 120h800 M0 160h800" stroke="black"/>
  </svg>`);
  const source = await sharp(svg).ensureAlpha().png().toBuffer();
  const result = await compressEvidenceSlice(source, { left: 0, top: 0, width: 800, height: 400 });
  const metadata = await sharp(result).metadata();
  assert.equal(metadata.width, 800);
  assert.equal(metadata.height, 400);
  const original = await sharp(source).removeAlpha().raw().toBuffer();
  const decoded = await sharp(result).removeAlpha().raw().toBuffer();
  let error = 0;
  for (let index = 0; index < original.length; index++) error += (original[index] - decoded[index]) ** 2;
  assert.ok(error / original.length <= 4.103);
});

test("preserves transparent evidence and its pixel values losslessly", async () => {
  const source = await sharp({ create: { width: 50, height: 30, channels: 4, background: "#ff000080" } })
    .png()
    .toBuffer();
  const result = await compressEvidenceSlice(source, { left: 0, top: 0, width: 50, height: 30 });
  assert.equal((await sharp(result).metadata()).format, "png");
  assert.deepEqual(await sharp(result).raw().toBuffer(), await sharp(source).raw().toBuffer());
});

test("reduces a detailed gradient without changing its pixels", async () => {
  const pixels = Buffer.alloc(400 * 400 * 3);
  for (let y = 0; y < 400; y++) {
    for (let x = 0; x < 400; x++) {
      const offset = (y * 400 + x) * 3;
      pixels[offset] = x % 256;
      pixels[offset + 1] = y % 256;
      pixels[offset + 2] = (x + y) % 256;
    }
  }
  const source = await sharp(pixels, { raw: { width: 400, height: 400, channels: 3 } })
    .png()
    .toBuffer();
  const result = await compressEvidenceSlice(source, { left: 0, top: 0, width: 400, height: 400 });
  const pdfSize = async (image) => {
    const doc = new PDFDocument();
    let size = 0;
    const done = new Promise((resolve, reject) => {
      doc.on("data", (chunk) => (size += chunk.length));
      doc.on("end", resolve);
      doc.on("error", reject);
    });
    doc.image(image, 0, 0, { width: 500 });
    doc.end();
    await done;
    return size;
  };
  assert.ok((await pdfSize(result)) <= (await pdfSize(source)) * 0.7);
  assert.deepEqual(await sharp(result).raw().toBuffer(), pixels);
});
