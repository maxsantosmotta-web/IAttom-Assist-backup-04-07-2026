// MCP tool-level OAuth recovery for a token rejected by the downstream API.
export function oauthRecovery(resourceUrl, error = "invalid_token") {
  const url = new URL(resourceUrl);
  const metadata = new URL("/.well-known/oauth-protected-resource" + url.pathname, url).href;
  const description = error === "insufficient_scope" ? "Permission profile is required" : "Reconnect your IAttom account";
  return {
    content: [{ type: "text", text: "Reconecte sua conta IAttom para continuar." }],
    isError: true,
    _meta: {
      "mcp/www_authenticate": [`Bearer resource_metadata="${metadata}", error="${error}", error_description="${description}"`]
    }
  };
}

export async function upstreamOauthRecovery(response, resourceUrl) {
  if (response.status === 401) return oauthRecovery(resourceUrl);
  // A 403 can instead mean a plan/credit/product permission restriction.
  if (response.status === 403) {
    const body = await response.clone().json().catch(() => null);
    if (body?.error === "Profile scope required") return oauthRecovery(resourceUrl, "insufficient_scope");
  }
  return null;
}
