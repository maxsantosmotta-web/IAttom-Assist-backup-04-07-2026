// Railway homologation only. Does not read the legacy provider credentials.
// Never use this launcher on a production or differently named environment.
import { spawnSync } from "node:child_process";
import { pathToFileURL } from "node:url";

const TEST_ENV_ID = "32965107-60c2-4259-966b-38f8fed7a00b";
const TEST_ENV_NAME = "stripe-upgrade-test";
const TEST_DB_NAME = "iattom_admin_homologation";
const TEST_API = "https://workspaceapi-server-stripe-upgrade-test.up.railway.app";
const TEST_FRONTEND = "https://workspaceiattom-assist-stripe-upgrade-test.up.railway.app";

function requireValue(value, regex, name) {
  if (!value || !regex.test(value)) throw new Error(`Homologation blocked: ${name} missing or invalid`);
  return value;
}

export function makeLaunch(mode, input) {
  if (input.RAILWAY_ENVIRONMENT_ID !== TEST_ENV_ID || input.RAILWAY_ENVIRONMENT_NAME !== TEST_ENV_NAME) {
    throw new Error("Homologation blocked: wrong Railway environment");
  }
  const env = {};
  for (const key of ["PATH", "HOME", "TMPDIR", "TEMP", "XDG_CACHE_HOME", "XDG_DATA_HOME", "PNPM_HOME", "CI", "LANG", "LC_ALL", "TZ", "PORT"]) {
    if (input[key] !== undefined) env[key] = input[key];
  }
  env.NODE_ENV = "production";
  env.PORT ??= "8080";
  env.RAILWAY_ENVIRONMENT_ID = TEST_ENV_ID;
  env.RAILWAY_ENVIRONMENT_NAME = TEST_ENV_NAME;
  if (mode === "api-build") return { env, args: ["--filter", "@workspace/api-server", "build"] };
  if (mode === "frontend-build" || mode === "frontend-start") {
    env.VITE_CLERK_PUBLISHABLE_KEY = requireValue(input.IATTOM_HOMOLOGATION_CLERK_PUBLISHABLE_KEY, /^pk_test_[A-Za-z0-9_+=/-]+$/, "development Clerk publishable key");
    env.API_SERVER_URL = "http://workspaceapi-server.railway.internal:8080";
    return { env, args: ["--filter", "@workspace/iattom-assist", mode === "frontend-build" ? "build" : "serve"] };
  }
  if (mode !== "api-start") throw new Error("Homologation blocked: unknown command");
  env.CLERK_PUBLISHABLE_KEY = requireValue(input.IATTOM_HOMOLOGATION_CLERK_PUBLISHABLE_KEY, /^pk_test_[A-Za-z0-9_+=/-]+$/, "development Clerk publishable key");
  env.CLERK_SECRET_KEY = requireValue(input.IATTOM_HOMOLOGATION_CLERK_SECRET_KEY, /^sk_test_[A-Za-z0-9_+=/-]+$/, "development Clerk secret key");
  env.STRIPE_SECRET_KEY = requireValue(input.IATTOM_HOMOLOGATION_STRIPE_SECRET_KEY, /^sk_test_[A-Za-z0-9_]+$/, "Stripe sandbox secret key");
  if (input.IATTOM_HOMOLOGATION_STRIPE_WEBHOOK_SECRET) env.STRIPE_WEBHOOK_SECRET = requireValue(input.IATTOM_HOMOLOGATION_STRIPE_WEBHOOK_SECRET, /^whsec_[A-Za-z0-9_]+$/, "Stripe sandbox webhook secret");
  let db;
  try {
    if (input.IATTOM_HOMOLOGATION_DATABASE_URL) db = new URL(input.IATTOM_HOMOLOGATION_DATABASE_URL);
    else {
      db = new URL(input.IATTOM_HOMOLOGATION_DB_BOOTSTRAP_URL);
      if (!["/railway", "/postgres"].includes(db.pathname)) throw new Error("Wrong bootstrap database");
      db.pathname = `/${TEST_DB_NAME}`;
    }
  } catch { throw new Error("Homologation blocked: dedicated database URL missing or invalid"); }
  if (!["postgres:", "postgresql:"].includes(db.protocol) || db.hostname !== "postgres.railway.internal" || db.pathname !== `/${TEST_DB_NAME}` || db.port !== "5432" || !db.username || !db.password || db.search || db.hash) {
    throw new Error("Homologation blocked: database must be the dedicated test database via private Railway network");
  }
  env.DATABASE_URL = db.toString();
  env.APP_PUBLIC_URL = TEST_API;
  env.RAILWAY_PUBLIC_DOMAIN = new URL(TEST_API).hostname;
  env.FRONTEND_URL = TEST_FRONTEND;
  env.CHATGPT_OPERATIONS_ENABLED = "false";
  env.CHATGPT_EXTERNAL_WRITES_ENABLED = "false";
  env.CHATGPT_MCP_WRITES_ENABLED = "false";
  env.ADMIN_PUSH_ENABLED = "false";
  // Legacy AI clients require values at import; a closed loopback target ensures
  // that this admin-only environment cannot perform any real AI generation.
  env.AI_INTEGRATIONS_OPENAI_BASE_URL = "http://127.0.0.1:9/v1";
  env.AI_INTEGRATIONS_OPENAI_API_KEY = "homologation-disabled";
  return { env, args: ["--filter", "@workspace/api-server", "start"] };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const {env, args} = makeLaunch(process.argv[2], process.env);
    const result = spawnSync("pnpm", args, { env, stdio: "inherit" });
    if (result.error) throw new Error("Homologation command could not be started");
    process.exit(result.status ?? 1);
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
}
