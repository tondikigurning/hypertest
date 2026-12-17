// Run as a separate process: login actions and credentials must not enter the
// scenario's Playwright reporter, trace, live preview, screenshots or video.
// The caller must consume stdout privately and never attach or log it: it holds
// an authenticated browser storage state.
import { chromium } from "playwright";
import { gmailTotp } from "./gmail-totp.mjs";

let stage = "initialization";
async function login() {
  const email = process.env.E2E_GMAIL_LOGIN_EMAIL;
  const useKnownSender = email?.toLowerCase() === process.env.E2E_CASE_INBOUND_KNOWN_SENDER_EMAIL?.trim().toLowerCase();
  const password = useKnownSender ? process.env.E2E_CASE_GMAIL_KNOWN_PASSWORD : process.env.E2E_CASE_GMAIL_PASSWORD;
  if (!email || !password) throw new Error("missing credentials");
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  const context = await browser.newContext({ locale: "en-US" });
  context.setDefaultTimeout(15_000);
  try {
    const page = await context.newPage();
    stage = "opening Google sign-in";
    process.stderr.write("Opening Google sign-in.\n");
    await page.goto("https://mail.google.com/", { waitUntil: "domcontentloaded", timeout: 45_000 });
    stage = "email entry";
    process.stderr.write("Entering Gmail account.\n");
    const emailInput = page.locator('input[name="identifier"]:visible');
    await emailInput.fill(email, { timeout: 30_000 });
    await emailInput.press("Enter");
    stage = "password entry";
    process.stderr.write("Entering Gmail password.\n");
    const passwordInput = page.locator('input[type="password"]:visible');
    await passwordInput.fill(password, { timeout: 30_000 });
    await passwordInput.press("Enter");
    stage = "verification challenge";
    const totpInput = page.locator('input[autocomplete="one-time-code"]:visible, input[name="totpPin"]:visible, input[name="Pin"][type="tel"]:visible');
    const alternative = page.getByText(/try another way/i).first();
    let outcome = await Promise.any([
      page.waitForURL((url) => url.hostname === "mail.google.com", { timeout: 45_000 }).then(() => "mail"),
      totpInput.waitFor({ state: "visible", timeout: 45_000 }).then(() => "totp"),
      alternative.waitFor({ state: "visible", timeout: 45_000 }).then(() => "alternative"),
    ]);
    if (outcome === "alternative" || page.url().includes("/challenge/skotp")) {
      if (!(await totpInput.isVisible()) || page.url().includes("/challenge/skotp")) {
        process.stderr.write("Selecting an alternative verification method.\n");
        await alternative.click();
        const authenticator = page.getByText(/authenticator/i).first();
        await authenticator.click({ timeout: 20_000 });
        await page.waitForURL((url) => !url.pathname.includes("/challenge/skotp"), { timeout: 20_000 });
      }
      await totpInput.waitFor({ state: "visible", timeout: 20_000 });
      outcome = "totp";
    }
    if (outcome === "totp") {
      const secret = useKnownSender ? process.env.E2E_CASE_GMAIL_KNOWN_TOTP_SECRET : process.env.E2E_CASE_GMAIL_TOTP_SECRET;
      if (!secret) throw new Error("missing authenticator secret");
      stage = "authenticator code submission";
      process.stderr.write("Submitting an authenticator code.\n");
      const remaining = 30_000 - (Date.now() % 30_000);
      if (remaining < 10_000) await page.waitForTimeout(remaining + 500);
      await totpInput.fill(gmailTotp(secret));
      await totpInput.press("Enter");
      await page.waitForURL((url) => url.hostname === "mail.google.com", { timeout: 45_000 });
    }
    stage = "capturing the authenticated Gmail session";
    process.stderr.write("Capturing the authenticated Gmail session.\n");
    // The authenticated redirect has completed. Gmail's inbox can take much
    // longer to render. Check Compose once, in the context that sends the email.
    const storageState = { cookies: await context.cookies(), origins: [] };
    await new Promise((resolve, reject) => process.stdout.write(`${JSON.stringify(storageState)}\n`, (error) =>
      error ? reject(error) : resolve()));
  } catch (error) {
    if (stage === "verification challenge" || stage === "password entry" || stage === "authenticator code submission") {
      const page = context.pages()[0];
      const indicators = await page.locator("body").innerText({ timeout: 3_000 }).catch(() => "");
      const categories = [
        ["phone prompt", /check your phone|tap yes|notification.*phone/i],
        ["alternative verification", /try another way/i],
        ["authenticator", /authenticator|verification code/i],
        ["browser rejected", /browser or app may not be secure/i],
        ["incorrect password", /wrong password|incorrect password/i],
        ["account not found", /couldn.t find your google account|could not find your google account/i],
        ["passkey prompt", /passkey|security key/i],
        ["too many attempts", /too many (?:failed )?attempts|try again later/i],
        ["account chooser", /choose an account/i],
        ["email entry remains visible", /enter your email|email or phone/i],
        ["security verification", /verify it.s you|verify your identity|confirm it.s you|unusual activity/i],
        ["account disabled", /account (?:has been |is )disabled/i],
        ["code rejected", /wrong code|incorrect code|invalid code|code.*(?:incorrect|invalid|expired)|try again with a new code/i],
      ].filter(([, pattern]) => pattern.test(indicators)).map(([name]) => name);
      process.stderr.write(`Verification screen indicators: ${categories.join(", ") || "unrecognized"}.\n`);
    }
    throw error;
  } finally {
    await browser.close();
  }
}

login().catch(() => {
  // Google may require a challenge that cannot be completed unattended. Do not
  // print browser errors: they can contain sensitive page or action details.
  process.stderr.write(`Gmail sign-in failed at ${stage} or requires an unsupported verification challenge.\n`);
  process.exitCode = 1;
});
