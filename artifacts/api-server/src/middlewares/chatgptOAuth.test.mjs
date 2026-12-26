import test from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync, sign } from "node:crypto";
import { createClerkClient } from "@clerk/express";
import { chatGPTAudiences, selectChatGPTAudience } from "./requireChatGPTAuth.ts";

const root = "https://iattom-mcp-preview-test.up.railway.app";
const privateUrl = root + "/mcp", publicUrl = root + "/mcp-public";
const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const jwtKey = publicKey.export({ type: "spki", format: "pem" });
const client = createClerkClient({
  publishableKey: "pk_test_" + Buffer.from("clerk.example.test$").toString("base64"),
  secretKey: "sk_test_fixture",
  telemetry: false
});
const encode = value => Buffer.from(JSON.stringify(value)).toString("base64url");
function token(aud, { expired = false, scope = "profile", type = "at+jwt" } = {}) {
  const now = Math.floor(Date.now() / 1000);
  const input = encode({ alg: "RS256", typ: type, kid: "fixture" }) + "." +
    encode({ iss: "https://clerk.example.test", sub: "user_fixture", ...(aud === undefined ? {} : { aud }), scope, client_id: "fixture", jti: "fixture", iat: now - 120, exp: now + (expired ? -60 : 300) });
  return input + "." + sign("RSA-SHA256", Buffer.from(input), privateKey).toString("base64url");
}
async function verify(accessToken) {
  const audience = selectChatGPTAudience(privateUrl, accessToken);
  if (!audience) return 401;
  const state = await client.authenticateRequest(new Request(audience, {
    headers: { authorization: "Bearer " + accessToken }
  }), { acceptsToken: "oauth_token", audience, jwtKey });
  if (!state.isAuthenticated) return 401;
  const auth = state.toAuth();
  return auth.userId && auth.scopes?.includes("profile") ? 200 : 403;
}
test("reproduces old production failure using the actual Clerk verifier", async () => {
  const state = await client.authenticateRequest(new Request(privateUrl, {
    headers: { authorization: "Bearer " + token(publicUrl) }
  }), { acceptsToken: "oauth_token", audience: privateUrl, jwtKey });
  assert.equal(state.isAuthenticated, false);
  assert.match(state.message, /audience/i);
});
test("private and public tokens both pass after correction, including audience arrays", async () => {
  for (const aud of [privateUrl, publicUrl, [publicUrl], [privateUrl, publicUrl]]) assert.equal(await verify(token(aud)), 200);
});
test("rejects wrong or absent audience, mismatched host and path", async () => {
  for (const aud of [undefined, root, root+"/other", "https://evil.example/mcp", publicUrl+"/"]) assert.equal(await verify(token(aud)), 401);
});
test("rejects expired, wrong signature and session JWT", async () => {
  assert.equal(await verify(token(publicUrl,{expired:true})),401);
  const jwt=token(publicUrl).split("."); jwt[2]="AAAA"; assert.equal(await verify(jwt.join(".")),401);
  assert.equal(await verify(token(publicUrl,{type:"JWT"})),401);
});
test("scope remains mandatory", async () => assert.equal(await verify(token(publicUrl,{scope:"email"})),403));
test("separate configured resource does not get broadened; opaque token retains existing verification", () => {
  assert.deepEqual(chatGPTAudiences(root+"/isolated"),[root+"/isolated"]);
  assert.deepEqual(chatGPTAudiences(publicUrl),[publicUrl,privateUrl]);
  assert.equal(selectChatGPTAudience(privateUrl,"opaque_fixture"),privateUrl);
  assert.throws(()=>chatGPTAudiences("http://example.test/mcp"));
});
