import { createHash, randomBytes } from "node:crypto";
import { publicAccessEnabled } from "../../shared/local-request.mjs";

function oauthError(message, stage, status) {
  const error = new Error(message);
  error.stage = stage;
  if (Number.isInteger(status)) error.status = status;
  return error;
}

async function responseJson(response, stage, message) {
  if (!response.ok) throw oauthError(message, stage, response.status);
  try {
    return await response.json();
  } catch {
    throw oauthError(message, stage, response.status);
  }
}

export function createGithubOAuth({ clientId, clientSecret, callbackUrl, request = fetch }) {
  const callback = new URL(callbackUrl);
  if (
    !(
      (callback.protocol === "http:" && ["localhost", "127.0.0.1"].includes(callback.hostname)) ||
      (publicAccessEnabled() && callback.protocol === "https:")
    ) ||
    callback.username ||
    callback.password ||
    callback.pathname !== "/api/auth/github/callback" ||
    callback.search ||
    callback.hash
  ) {
    throw new Error("GitHub OAuth callback must be a loopback HTTP URL or an enabled public HTTPS URL.");
  }
  if (!clientId || !clientSecret) throw new Error("GitHub OAuth is not configured.");
  return {
    start() {
      const state = randomBytes(32).toString("base64url");
      const verifier = randomBytes(32).toString("base64url");
      const challenge = createHash("sha256").update(verifier).digest("base64url");
      const url = new URL("https://github.com/login/oauth/authorize");
      url.search = new URLSearchParams({
        client_id: clientId,
        scope: "offline_access repo",
        redirect_uri: callback.href,
        state,
        code_challenge: challenge,
        code_challenge_method: "S256",
      }).toString();
      return { state, verifier, url: url.href };
    },
    async exchange(code, verifier) {
      if (typeof code !== "string" || !code || code.length > 2048 || !/^[A-Za-z0-9_-]{43}$/.test(verifier || ""))
        throw new Error("GitHub authorization failed.");
      let response;
      try {
        response = await request("https://github.com/login/oauth/access_token", {
          method: "POST",
          headers: { Accept: "application/json", "Content-Type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams({
            client_id: clientId,
            client_secret: clientSecret,
            code,
            redirect_uri: callback.href,
            code_verifier: verifier,
          }).toString(),
          redirect: "error",
          signal: AbortSignal.timeout(15000),
        });
      } catch (error) {
        throw oauthError("GitHub token exchange request failed.", "token_exchange", error.status);
      }
      const tokens = await responseJson(response, "token_exchange", "GitHub token exchange failed.");
      if (typeof tokens.access_token !== "string" || !tokens.access_token || tokens.error)
        throw oauthError("GitHub token exchange returned no access token.", "token_exchange", response.status);
      let profileResponse;
      try {
        profileResponse = await request("https://api.github.com/user", {
          headers: {
            Authorization: `Bearer ${tokens.access_token}`,
            Accept: "application/vnd.github+json",
            "User-Agent": "Automation-Workspace",
          },
          redirect: "error",
          signal: AbortSignal.timeout(15000),
        });
      } catch (error) {
        throw oauthError("GitHub profile request failed.", "user_fetch", error.status);
      }
      const profile = await responseJson(profileResponse, "user_fetch", "GitHub profile request failed.");
      if (
        !Number.isSafeInteger(profile.id) ||
        profile.id <= 0 ||
        typeof profile.login !== "string" ||
        !profile.login ||
        profile.login.length > 256
      )
        throw oauthError("GitHub profile is invalid.", "user_fetch", profileResponse.status);
      let email = typeof profile.email === "string" && profile.email.includes("@") ? profile.email : undefined;
      if (!email) {
        try {
          const emailsResponse = await request("https://api.github.com/user/emails", {
            headers: {
              Authorization: `Bearer ${tokens.access_token}`,
              Accept: "application/vnd.github+json",
              "User-Agent": "Automation-Workspace",
            },
            redirect: "error",
            signal: AbortSignal.timeout(15000),
          });
          if (emailsResponse.ok) {
            const emails = await emailsResponse.json();
            if (Array.isArray(emails)) {
              const usable = emails.filter(
                (entry) =>
                  entry && entry.verified === true && typeof entry.email === "string" && entry.email.includes("@"),
              );
              email = usable.find((entry) => entry.primary)?.email || usable[0]?.email;
            }
          } else {
            // biome-ignore lint/suspicious/noConsole: Optional GitHub email lookup failures need observable fallback logs.
            console.error("[auth.github.oauth]", {
              stage: "user_emails_fetch",
              status: emailsResponse.status,
              fallback: "noreply",
            });
          }
        } catch (error) {
          // biome-ignore lint/suspicious/noConsole: Optional GitHub email lookup failures need observable fallback logs.
          console.error("[auth.github.oauth]", {
            stage: "user_emails_fetch",
            category: error instanceof Error ? error.name : "unknown",
            fallback: "noreply",
          });
        }
      }
      email ||= `${profile.id}+${profile.login}@users.noreply.github.com`;
      const expiry = (seconds) =>
        Number.isSafeInteger(seconds) && seconds > 0 ? new Date(Date.now() + seconds * 1000) : null;
      return {
        githubId: String(profile.id),
        displayName: profile.login,
        email,
        accessToken: tokens.access_token,
        refreshToken: typeof tokens.refresh_token === "string" ? tokens.refresh_token : undefined,
        expiresAt: expiry(tokens.expires_in),
        refreshExpiresAt: expiry(tokens.refresh_token_expires_in),
      };
    },
  };
}
