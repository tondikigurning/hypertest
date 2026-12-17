import PDFDocument from "pdfkit";
import sharp from "sharp";

const colors = {
  ink: "#17233a",
  muted: "#64748b",
  line: "#e5eaf1",
  pale: "#f5f7fa",
  blue: "#315f9c",
};
const statuses = [
  ["passed", "Passed", "#187356"],
  ["failed", "Failed", "#b43e43"],
  ["skipped", "Skipped", "#a16a19"],
  ["not run", "Not run", "#64748b"],
  ["unmatched", "Unmatched", "#7657a4"],
];
const title = (value) => value.replaceAll("-", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
const date = (value) => {
  const parsed = value ? new Date(value) : null;
  return parsed && Number.isFinite(parsed.getTime())
    ? `${new Intl.DateTimeFormat("en-GB", {
        timeZone: "Asia/Jakarta",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hourCycle: "h23",
      }).format(parsed)} WIB`
    : null;
};
const left = (doc) => doc.page.margins.left;
const width = (doc) => doc.page.width - doc.page.margins.left - doc.page.margins.right;
const bottom = (doc) => doc.page.height - doc.page.margins.bottom;
function ensure(doc, amount) {
  if (doc.y + amount > bottom(doc)) doc.addPage();
}
function text(doc, value, size = 9, color = colors.ink, options = {}) {
  doc
    .font("Helvetica")
    .fontSize(size)
    .fillColor(color)
    .text(String(value), left(doc), doc.y, { width: width(doc), ...options });
}
function section(doc, label) {
  ensure(doc, 54);
  doc.moveDown(0.7).font("Helvetica-Bold").fontSize(12).fillColor(colors.ink).text(label);
  doc.moveDown(0.35);
}
function rule(doc) {
  doc
    .moveTo(left(doc), doc.y)
    .lineTo(left(doc) + width(doc), doc.y)
    .strokeColor(colors.line)
    .lineWidth(0.7)
    .stroke();
}
function statusColor(status) {
  return statuses.find(([key]) => key === status)?.[2] || colors.muted;
}

// PDFKit can expand PNG transparency, so compare the actual embedded sizes.
async function embeddedSize(image) {
  const doc = new PDFDocument();
  let size = 0;
  const done = new Promise((resolve, reject) => {
    doc.on("data", (chunk) => (size += chunk.length));
    doc.on("end", () => resolve(size));
    doc.on("error", reject);
  });
  doc.image(image, 0, 0, { width: 1 });
  doc.end();
  return done;
}

export async function compressEvidenceSlice(data, region) {
  const source = sharp(data).extract(region);
  const [stats, baseline] = await Promise.all([source.clone().stats(), source.clone().png().toBuffer()]);
  let best = baseline;
  let bestSize = await embeddedSize(baseline);
  const pipeline = stats.isOpaque ? source.clone().removeAlpha() : source.clone();
  const candidates = await Promise.all([
    pipeline.clone().png({ compressionLevel: 9, adaptiveFiltering: true }).toBuffer(),
    ...(stats.isOpaque
      ? [
          pipeline.clone().png({ palette: true, quality: 95, effort: 3, dither: 0 }).toBuffer(),
          pipeline.clone().jpeg({ quality: 88, chromaSubsampling: "4:4:4" }).toBuffer(),
        ]
      : []),
  ]);
  const original = await pipeline.clone().toColourspace("srgb").raw().toBuffer();
  for (const candidate of candidates) {
    const size = await embeddedSize(candidate);
    if (size >= bestSize) continue;
    const decoded = await sharp(candidate).toColourspace("srgb").raw().toBuffer();
    if (original.length !== decoded.length) continue;
    let error = 0;
    for (let index = 0; index < original.length; index++) error += (original[index] - decoded[index]) ** 2;
    // Require at least 42 dB PSNR at the original resolution.
    if (error / original.length > 4.103) continue;
    best = candidate;
    bestSize = size;
  }
  return best;
}

async function drawImage(doc, image) {
  const meta = await sharp(image.data).metadata();
  const imageWidth = width(doc);
  const maxHeight = bottom(doc) - doc.page.margins.top - 120;
  const sliceHeight = Math.max(1, Math.floor((maxHeight * meta.width) / imageWidth));
  for (let top = 0; top < meta.height; top += sliceHeight) {
    const height = Math.min(sliceHeight, meta.height - top);
    const part = await compressEvidenceSlice(image.data, { left: 0, top, width: meta.width, height });
    const displayHeight = (height * imageWidth) / meta.width;
    const caption = `${image.example || "Evidence"} · ${image.name}${top ? " (continued)" : ""}`;
    doc.font("Helvetica").fontSize(8);
    const captionHeight = doc.heightOfString(caption, { width: imageWidth });
    ensure(doc, displayHeight + captionHeight + 16);
    text(doc, caption, 8, colors.muted);
    doc.y += 5;
    doc.image(part, left(doc), doc.y, { width: imageWidth });
    doc.y += displayHeight + 12;
  }
}

function matchesCatalogStep(catalogStep, recordedStep) {
  const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const pattern = catalogStep
    .split(/(<[^>]+>)/g)
    .map((part) => (/^<[^>]+>$/.test(part) ? ".+?" : escapeRegex(part)))
    .join("");
  return new RegExp(`^${pattern}$`, "i").test(recordedStep.trim());
}

async function drawStep(doc, step, images) {
  doc.font("Helvetica-Bold").fontSize(9);
  const stepHeight = doc.heightOfString(step, { width: width(doc) });
  let firstImageHeight = 0;
  if (images.length) {
    const meta = await sharp(images[0].data).metadata();
    firstImageHeight = Math.min((meta.height * width(doc)) / meta.width, bottom(doc) - doc.page.margins.top - 120) + 35;
  }
  ensure(doc, Math.min(stepHeight + firstImageHeight + 18, bottom(doc) - doc.page.margins.top));
  doc
    .font("Helvetica-Bold")
    .fontSize(9)
    .fillColor(colors.ink)
    .text(step, left(doc), doc.y, { width: width(doc) });
  doc.moveDown(0.35);
  for (const image of images) {
    try {
      await drawImage(doc, image);
    } catch {
      text(doc, `Unable to render ${image.name}.`, 9, colors.muted);
    }
  }
  doc.moveDown(0.4);
}

export async function renderReport(doc, { rows, scope, environment, bugs, tickets }) {
  const x = left(doc);
  const w = width(doc);
  const generated = date(new Date());
  doc.font("Helvetica-Bold").fontSize(9).fillColor(colors.blue).text("HYPERTEST  /  REPORT");
  doc
    .moveDown(0.7)
    .font("Helvetica-Bold")
    .fontSize(24)
    .fillColor(colors.ink)
    .text(title(scope.split("/").join(" / ")), { width: w });
  doc.moveDown(0.3);
  text(doc, `${environment.toUpperCase()}  ·  ${rows.length} scenarios  ·  Exported ${generated}`, 9, colors.muted);
  doc.moveDown(1.2);
  rule(doc);
  section(doc, "Results at a glance");
  text(doc, "Latest recorded result for each scenario", 9, colors.muted);
  doc.moveDown(0.8);
  const cell = w / statuses.length;
  const top = doc.y;
  statuses.forEach(([key, label, color], index) => {
    const cellX = x + index * cell;
    doc.roundedRect(cellX + 2, top, cell - 4, 61, 5).fill(colors.pale);
    doc
      .font("Helvetica-Bold")
      .fontSize(19)
      .fillColor(color)
      .text(String(rows.filter((row) => row.status === key).length), cellX + 2, top + 10, {
        width: cell - 4,
        align: "center",
        lineBreak: false,
      });
    doc
      .font("Helvetica")
      .fontSize(8)
      .fillColor(colors.muted)
      .text(label, cellX + 2, top + 39, { width: cell - 4, align: "center", lineBreak: false });
  });
  doc.y = top + 72;
  text(
    doc,
    "Steps reflect the catalog at export; earlier results may refer to a different definition.",
    8,
    colors.muted,
  );
  if (rows.some((row) => row.status === "unmatched"))
    text(doc, "Unmatched: missing or duplicate scenario ID; result cannot be matched.", 8, colors.muted);
  ensure(doc, 105);
  section(doc, "Scenarios");
  for (const row of rows) {
    const id = row.id || "ID unavailable";
    const scenarioTitle = row.title || "Untitled scenario";
    const contentWidth = w - 112;
    const idHeight = doc.font("Helvetica-Bold").fontSize(8).heightOfString(id, { width: contentWidth });
    const titleHeight = doc.font("Helvetica").fontSize(10).heightOfString(scenarioTitle, { width: contentWidth });
    const rowHeight = Math.max(32, idHeight + titleHeight + 5) + 20;
    ensure(doc, rowHeight);
    const top = doc.y;
    doc
      .font("Helvetica-Bold")
      .fontSize(8)
      .fillColor(colors.blue)
      .text(id, x + 2, top + 9, { width: contentWidth });
    doc
      .font("Helvetica")
      .fontSize(10)
      .fillColor(colors.ink)
      .text(scenarioTitle, x + 2, top + 14 + idHeight, { width: contentWidth });
    doc.roundedRect(x + w - 92, top + 9, 90, 22, 5).fill(colors.pale);
    doc
      .font("Helvetica-Bold")
      .fontSize(8)
      .fillColor(statusColor(row.status))
      .text(title(row.status).toUpperCase(), x + w - 92, top + 16, {
        width: 90,
        align: "center",
        lineBreak: false,
      });
    doc.y = top + rowHeight;
    rule(doc);
  }
  const ticketMap = new Map(tickets);
  const bugSet = new Set(bugs);
  for (const row of rows) {
    doc.addPage();
    doc.x = x;
    doc.font("Helvetica-Bold").fontSize(9).fillColor(colors.blue).text("SCENARIO DETAILS");
    doc.moveDown(0.7);
    text(doc, row.file, 8, colors.muted);
    doc.moveDown(0.6);
    doc.font("Helvetica-Bold").fontSize(9).fillColor(statusColor(row.status)).text(title(row.status).toUpperCase());
    doc
      .moveDown(0.25)
      .font("Helvetica-Bold")
      .fontSize(15)
      .fillColor(colors.ink)
      .text(row.title || "Untitled scenario", { width: w });
    doc.moveDown(0.25);
    const metadata = [row.id || "ID unavailable", row.line != null ? `Line ${row.line}` : null]
      .filter(Boolean)
      .join("  ·  ");
    text(doc, metadata, 8, colors.muted);
    if (row.status !== "unmatched" && (bugSet.has(row.id) || ticketMap.has(row.id)))
      text(doc, `${bugSet.has(row.id) ? "Known bug  " : ""}${ticketMap.get(row.id) || ""}`, 8, colors.muted);
    doc.moveDown(0.8);
    rule(doc);
    const steps = [...(row.background || []), ...(row.steps || [])];
    const imagesByName = new Map(row.evidence.images.map((image) => [image.name, image]));
    const usedImages = new Set();
    section(doc, "Steps");
    const examples = (row.result?.examples || []).filter((example) => example.steps?.length);
    const recordedTitles = [];
    if (!steps.length && !examples.length) text(doc, "No steps available.", 9, colors.muted);
    for (const example of examples) {
      if (examples.length > 1) {
        ensure(doc, 38);
        doc.font("Helvetica-Bold").fontSize(10).fillColor(colors.blue).text(example.title);
        doc.moveDown(0.4);
      }
      for (const resultStep of example.steps) {
        if (!resultStep.title) continue;
        recordedTitles.push(resultStep.title);
        const images = row.evidence.images
          .filter(
            (image) =>
              (resultStep.evidenceName && imagesByName.get(resultStep.evidenceName) === image) ||
              (image.exampleId === example.id && image.stepId != null && image.stepId === resultStep.id),
          )
          .filter((image) => !usedImages.has(image.name));
        for (const image of images) usedImages.add(image.name);
        await drawStep(doc, resultStep.title, images);
      }
    }
    const remainingSteps = steps.filter(
      (step) => !recordedTitles.some((recorded) => matchesCatalogStep(step, recorded)),
    );
    if (examples.length && remainingSteps.length) section(doc, "Other catalog steps");
    for (const step of remainingSteps) await drawStep(doc, step, []);
    const remaining = row.evidence.images.filter((image) => !usedImages.has(image.name));
    if (remaining.length) {
      section(doc, "Other evidence");
      text(doc, "These images could not be linked to a specific step.", 8, colors.muted);
      doc.moveDown(0.5);
      for (const image of remaining) {
        try {
          await drawImage(doc, image);
        } catch {
          text(doc, `Unable to render ${image.name}.`, 9, colors.muted);
        }
      }
    }
    if (row.result && row.evidence.note) {
      doc.moveDown(0.5);
      text(doc, row.evidence.note, 9, colors.muted);
    }
    if (row.result?.examples?.length > 1) {
      section(doc, "Example results");
      for (const example of row.result.examples) text(doc, `${example.title}  ·  ${example.status}`);
    }
  }
  const pages = doc.bufferedPageRange();
  for (let page = 0; page < pages.count; page++) {
    doc.switchToPage(page);
    const y = doc.page.height - 34;
    doc.page.margins.bottom = 0;
    doc
      .font("Helvetica")
      .fontSize(8)
      .fillColor(colors.muted)
      .text("HYPERTEST  /  QA REPORT", x, y, { width: w / 2, lineBreak: false });
    doc.text(`${page + 1} / ${pages.count}`, x + w / 2, y, { width: w / 2, align: "right", lineBreak: false });
    doc.page.margins.bottom = 50;
  }
}
