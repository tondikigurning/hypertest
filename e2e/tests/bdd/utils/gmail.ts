import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import type { TestInfo } from "@playwright/test";

function runGmailProcess(script: string, options: {
    input?: string;
    email?: string;
    timeout: number;
}): Promise<string> {
    return new Promise((resolve, reject) => {
        const child = spawn(process.execPath, [fileURLToPath(new URL(script, import.meta.url))], {
            env: { ...process.env, DEBUG: "", PWDEBUG: "", E2E_GMAIL_LOGIN_EMAIL: options.email },
            stdio: [options.input ? "pipe" : "ignore", "pipe", "pipe"],
            timeout: options.timeout,
            windowsHide: true,
        });
        let result = "";
        let diagnostic = "";
        child.stdout?.setEncoding("utf8").on("data", (chunk) => {
            result += chunk;
            // Both helpers flush a complete result before closing Chrome.
            // A slow teardown must not hold up a confirmed send or sign-in.
            if (result.endsWith("\n")) resolve(result.trimEnd());
        });
        child.stderr?.setEncoding("utf8").on("data", (chunk) => { diagnostic += chunk; });
        child.stdin?.on("error", () => { /* Process exit reports the actionable failure. */ });
        child.stdin?.end(options.input);
        child.on("error", () => reject(new Error("Could not start the isolated Gmail process.")));
        child.on("close", (code) => {
            if (code === 0 && result) resolve(result);
            else {
                const safeLines = diagnostic.split(/\r?\n/).filter((line) =>
                    /^(Gmail (?:sign-in )?failed at |Gmail compose page: |Verification screen indicators: |Opening Google sign-in\.|Entering Gmail|Selecting an alternative|Submitting an authenticator|Capturing the authenticated Gmail session)/.test(line));
                reject(new Error(["The isolated Gmail process did not complete.", ...safeLines].join(" ")));
            }
        });
    });
}

export class GmailSender {
    private storageState: unknown;

    async signIn(email: string): Promise<void> {
        const state = await runGmailProcess("./gmail-login.mjs", { email, timeout: 220_000 });
        try {
            this.storageState = JSON.parse(state);
        } catch {
            throw new Error("Gmail did not return a usable session.");
        }
    }

    async send(email: { recipient: string; subject: string; body: string }, testInfo: TestInfo): Promise<void> {
        if (!this.storageState) throw new Error("A controlled Gmail session is required before sending.");
        const videoDir = testInfo.outputPath("gmail-video");
        const path = await runGmailProcess("./gmail-send.mjs", {
            input: JSON.stringify({ ...email, storageState: this.storageState, videoDir }),
            timeout: 85_000,
        });
        await testInfo.attach("Gmail send", { path, contentType: "video/webm" });
    }
}
