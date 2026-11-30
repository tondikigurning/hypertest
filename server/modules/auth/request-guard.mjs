import { isAllowedRequest, isSameOrigin } from "../../shared/local-request.mjs";

export function requireLocalSameOrigin(req, res, next) {
  res.setHeader("Cache-Control", "no-store");
  if (!isAllowedRequest(req)) return res.status(403).json({ error: "Local requests only." });
  if (!["GET", "HEAD"].includes(req.method) && !isSameOrigin(req))
    return res.status(403).json({ error: "Invalid request origin." });
  return next();
}
