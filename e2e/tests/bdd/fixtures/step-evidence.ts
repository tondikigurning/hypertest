import { createBdd } from "playwright-bdd";
import { test } from "./base.fixture";

const { BeforeStep, AfterStep } = createBdd(test);

if (process.env.EVENTS_FILE) {
  BeforeStep(async ({ $bddContext, $testInfo }) => {
    await $testInfo.attach(`bdd-step-marker-${$bddContext.stepIndex + 1}`, { body: "", contentType: "text/plain" });
  });
  AfterStep(async ({ $bddContext, $testInfo }) => {
    if ($bddContext.step.error || $testInfo.status === "skipped") return;
    await $testInfo.attach(`bdd-step-success-${$bddContext.stepIndex + 1}-${$bddContext.bddTestData.steps.length}`, {
      body: "",
      contentType: "text/plain",
    });
  });
}

if (process.env.HYPERTEST_STEP_EVIDENCE === "1") {
  AfterStep(async ({ context, $bddContext, $testInfo }) => {
    const page = context
      .pages()
      .filter((item) => !item.isClosed())
      .at(-1);
    if (!page) return;
    try {
      const imagePath = $testInfo.outputPath(`bdd-step-${$bddContext.stepIndex + 1}.png`);
      await page.screenshot({
        path: imagePath,
        timeout: 3000,
        mask: [
          page.locator(
            'input[type="password"], input[autocomplete="current-password"], input[autocomplete="new-password"], input[autocomplete="username"], input#password, input#identifier',
          ),
        ],
      });
      await $testInfo.attach(`bdd-step-${$bddContext.stepIndex + 1}`, { path: imagePath, contentType: "image/png" });
    } catch {
      // A missing screenshot must not change the scenario outcome.
    }
  });
}
