// Keep Google sessions and compose controls outside the test runner's tracing.
import { randomUUID } from "node:crypto";
import { mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";

let stage = "starting Chrome";
let browser;
let page;
try {
  const { storageState, recipient, subject, body, videoDir } = JSON.parse(readFileSync(0, "utf8"));
  browser = await chromium.launch({ channel: "chrome" });
  const context = await browser.newContext({
    storageState,
    viewport: { width: 1440, height: 900 },
  });
  // A stale session must fail without recording a Google sign-in page.
  await context.route("https://accounts.google.com/**", (route) =>
    route.request().isNavigationRequest() ? route.abort() : route.continue());
  page = await context.newPage();
  await page.goto("https://mail.google.com/", { waitUntil: "domcontentloaded", timeout: 30_000 });
  stage = "opening Gmail Compose";
  await page.getByRole("button", { name: "Compose", exact: true }).click({ timeout: 30_000 });
  const composer = page.getByRole("dialog").filter({
    has: page.getByRole("textbox", { name: "Message Body", exact: true }),
  });
  await composer.waitFor({ timeout: 20_000 });
  // Start after Compose opens, and keep unrelated inbox messages off the video.
  await composer.evaluate((dialog) => {
    for (const inbox of document.querySelectorAll('[role="main"]')) {
      if (!inbox.contains(dialog)) inbox.style.setProperty("visibility", "hidden", "important");
    }
  });
  mkdirSync(videoDir, { recursive: true });
  const videoPath = join(videoDir, `${randomUUID()}.webm`);
  await page.screencast.start({ path: videoPath, size: { width: 1280, height: 800 } });
  stage = "entering the test email";
  const to = composer.getByRole("combobox", { name: "To recipients", exact: true });
  await to.fill(recipient);
  await to.press("Enter");
  await composer.getByRole("textbox", { name: "Subject", exact: true }).fill(subject);
  await composer.getByRole("textbox", { name: "Message Body", exact: true }).fill(body);
  stage = "sending the message; check Sent before retrying";
  await composer.getByRole("button", { name: "Send", exact: true }).click();
  await page.getByText("Message sent", { exact: true }).waitFor({ timeout: 15_000 });
  stage = "saving video after Gmail confirmed the send";
  await page.screencast.stop();
  await new Promise((resolve, reject) => process.stdout.write(`${videoPath}\n`, (error) =>
    error ? reject(error) : resolve()));
  await context.close();
} catch {
  if (page && stage === "opening Gmail Compose") {
    const host = new URL(page.url()).hostname;
    process.stderr.write(`Gmail compose page: ${host === "mail.google.com" ? "in Gmail" : "outside Gmail"}.\n`);
  }
  process.stderr.write(`Gmail failed at ${stage}.\n`);
  process.exitCode = 1;
} finally {
  await browser?.close();
}
