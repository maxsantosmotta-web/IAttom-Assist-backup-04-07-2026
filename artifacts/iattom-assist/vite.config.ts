import { defineConfig, type Plugin, type ProxyOptions } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { execFileSync } from "node:child_process";
import path from "path";

const rawPort = process.env.PORT ?? "8080";
const port = Number(rawPort);

if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

const basePath = process.env.BASE_PATH ?? "/";
const defaultApiServerUrl = "http://workspaceapi-server.railway.internal:8080";
const apiServerUrl = (process.env.API_SERVER_URL?.trim() || defaultApiServerUrl).replace(/\/+$/, "");
const apiProxy: Record<string, string | ProxyOptions> = {
  "/api": {
    target: apiServerUrl,
    changeOrigin: true,
    secure: apiServerUrl.startsWith("https://"),
  },
};

const isReplitDevelopment =
  process.env.NODE_ENV !== "production" && process.env.REPL_ID !== undefined;

const replitDevelopmentPlugins = isReplitDevelopment
  ? await Promise.all([
      import("@replit/vite-plugin-runtime-error-modal").then((m) =>
        m.default(),
      ),
      import("@replit/vite-plugin-cartographer").then((m) =>
        m.cartographer({
          root: path.resolve(import.meta.dirname, ".."),
        }),
      ),
      import("@replit/vite-plugin-dev-banner").then((m) => m.devBanner()),
    ])
  : [];

const googlePlayTwaBillingBuild: Plugin = {
  name: "google-play-twa-billing-build",
  apply: "build",
  buildStart() {
    execFileSync(
      process.execPath,
      [path.resolve(import.meta.dirname, "scripts/patch-google-play-twa-billing.mjs")],
      { stdio: "inherit" },
    );
  },
};

const iattomRuntimeSafety: Plugin = {
  name: "iattom-runtime-safety",
  enforce: "pre",
  transform(code, id) {
    const normalizedId = id.replaceAll("\\", "/");

    // The legacy build hook intentionally pins OAuth to the official domain.
    // Only the isolated homologation build keeps authentication on its own origin.
    if (process.env.VITE_IATTOM_HOMOLOGATION === "true" &&
      (normalizedId.endsWith("/src/pages/SignInPage.tsx") || normalizedId.endsWith("/src/pages/SignUpPage.tsx"))) {
      const marker = 'const canonicalOrigin = "https://www.iattomassist.com.br";';
      if (!code.includes(marker)) throw new Error("Homologation OAuth redirect marker missing");
      return { code: code.replace(marker, "const canonicalOrigin = window.location.origin;"), map: null };
    }

    // The hosted Clerk component implements verification challenges (including MFA)
    // without altering Clerk settings, identities or the official sign-in screen.
    if (process.env.VITE_IATTOM_HOMOLOGATION === "true" &&
      normalizedId.endsWith("/src/App.tsx")) {
      const marker = 'import { SignInPage } from "@/pages/SignInPage";';
      if (!code.includes(marker)) throw new Error("Homologation sign-in import marker missing");
      const replacement = `import { SignIn as ClerkHomologationSignIn } from "@clerk/react";
function SignInPage() {
  return <main className="min-h-[100dvh] flex flex-col items-center justify-center bg-[#0a0a0a] px-4 py-8">
    <p className="mb-5 text-sm text-[#C9A84C]">IAttom Assist — Ambiente de homologação</p>
    <ClerkHomologationSignIn routing="path" path="/sign-in" forceRedirectUrl="/dashboard" signUpUrl="/sign-up" />
  </main>;
}`;
      return { code: code.replace(marker, replacement), map: null };
    }


    if (normalizedId.endsWith("/src/pages/admin/AdminOverview.tsx")) {
      if (!code.includes("analytics.planRevenue.find(")) return null;

      const patched = code.replaceAll(
        "analytics.planRevenue.find(",
        "(analytics.planRevenue ?? []).find(",
      );

      return { code: patched, map: null };
    }

    if (normalizedId.endsWith("/src/pages/dashboard/Settings.tsx")) {
      const patched = code.replace(/\s+capture="user"/, "");
      return patched === code ? null : { code: patched, map: null };
    }

    return null;
  },
};

export default defineConfig({
  base: basePath,
  plugins: [
    googlePlayTwaBillingBuild,
    iattomRuntimeSafety,
    react(),
    tailwindcss({ optimize: false }),
    ...replitDevelopmentPlugins,
  ],
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "src"),
      "@assets": path.resolve(import.meta.dirname, "..", "..", "attached_assets"),
    },
    dedupe: ["react", "react-dom"],
  },
  root: path.resolve(import.meta.dirname),
  build: {
    outDir: path.resolve(import.meta.dirname, "dist/public"),
    emptyOutDir: true,
  },
  server: {
    port,
    strictPort: true,
    host: "0.0.0.0",
    allowedHosts: true,
    proxy: apiProxy,
    fs: {
      strict: true,
    },
  },
  preview: {
    port,
    host: "0.0.0.0",
    allowedHosts: true,
    proxy: apiProxy,
  },
});