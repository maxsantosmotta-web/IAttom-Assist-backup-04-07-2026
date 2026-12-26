import { clerkClient } from "@clerk/express";
import type { Request, Response, NextFunction } from "express";

/** Only the configured MCP resource and its exact sibling route are valid.
 * Keep the private and public transports compatible without accepting other audiences.
 */
export function chatGPTAudiences(resourceUrl: string): string[] {
  const url = new URL(resourceUrl);
  if (url.protocol !== "https:" || url.username || url.password || url.search || url.hash) {
    throw new Error("Invalid MCP resource URL");
  }
  if (url.pathname !== "/mcp" && url.pathname !== "/mcp-public") {
    return [resourceUrl];
  }
  return [resourceUrl, new URL(url.pathname === "/mcp" ? "/mcp-public" : "/mcp", url).href];
}

/**
 * The locked Clerk SDK incorrectly nests OAuth audience arrays internally.
 * Select the exact allowed audience from the untrusted JWT solely as a routing
 * hint; Clerk still verifies the signature, expiration and selected audience.
 * Preserve the original Clerk verification for opaque tokens.
 */
export function selectChatGPTAudience(resourceUrl: string, token: string): string | null {
  const allowed = chatGPTAudiences(resourceUrl);
  const segments = token.split(".");
  if (segments.length !== 3) return resourceUrl;
  try {
    const payload = JSON.parse(Buffer.from(segments[1], "base64url").toString("utf8"));
    const audiences = typeof payload.aud === "string" ? [payload.aud] :
      Array.isArray(payload.aud) && payload.aud.every((a: unknown) => typeof a === "string") ? payload.aud : [];
    return allowed.find(audience => audiences.includes(audience)) ?? null;
  } catch {
    return null;
  }
}

/** Only for the isolated ChatGPT routes; regular web sessions keep their existing middleware. */
export async function requireChatGPTAuth(req: Request, res: Response, next: NextFunction): Promise<void> {
  const resourceUrl = process.env.CHATGPT_MCP_RESOURCE_URL;
  if (!resourceUrl) {
    res.status(503).json({ error: "ChatGPT integration not configured" });
    return;
  }

  const authorization = req.get("authorization") ?? "";
  if (!/^Bearer \S+$/.test(authorization)) {
    res.status(401).json({ error: "OAuth token required" });
    return;
  }

  try {
    const audience = selectChatGPTAudience(resourceUrl, authorization.slice(7));
    if (!audience) {
      req.log.warn("ChatGPT OAuth rejected: missing or mismatched audience");
      res.status(401).json({ error: "Invalid OAuth token" });
      return;
    }
    const state = await clerkClient.authenticateRequest(
      new Request(audience, { headers: { authorization } }),
      { acceptsToken: "oauth_token", audience },
    );
    if (!state.isAuthenticated) {
      // Never log bearer tokens, decoded claims, or personal data.
      req.log.warn({ reason: state.reason }, "ChatGPT OAuth rejected");
      res.status(401).json({ error: "Invalid OAuth token" });
      return;
    }
    const auth = state.toAuth();
    if (!auth.userId || !auth.scopes?.includes("profile")) {
      res.status(403).json({ error: "Profile scope required" });
      return;
    }
    (req as Request & { clerkUserId: string }).clerkUserId = auth.userId;
    next();
  } catch (error) {
    req.log.error({ error }, "ChatGPT OAuth verification failed");
    res.status(503).json({ error: "OAuth verification unavailable" });
  }
}
