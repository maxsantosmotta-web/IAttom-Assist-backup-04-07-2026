import { RegistrationAttribution } from "@/components/RegistrationAttribution";
import { captureRegistrationSource } from "@/lib/registrationSource";
import { useEffect, useRef, useState, lazy, Suspense } from "react";
import { Switch, Route, Redirect, Router as WouterRouter, useLocation } from "wouter";
import { QueryClient, QueryClientProvider, useQueryClient } from "@tanstack/react-query";
import { ClerkProvider, Show, useClerk, AuthenticateWithRedirectCallback } from "@clerk/react";
import { ptBR } from "@clerk/localizations";
import { shadcn } from "@clerk/themes";
import { AnimatePresence } from "framer-motion";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { LoadingScreen } from "@/components/LoadingScreen";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import NotFound from "@/pages/not-found";
import { SidebarLayout } from "@/components/layout/SidebarLayout";
import { AdminLayout } from "@/components/layout/AdminLayout";
import { AdminGuard } from "@/pages/admin/AdminGuard";
import { LandingPage } from "@/pages/LandingPage";
import { SignUpPage } from "@/pages/SignUpPage";
import { SignInPage } from "@/pages/SignInPage";
import { TermsPage } from "@/pages/TermsPage";
import { PrivacyPage } from "@/pages/PrivacyPage";
import { AboutPage } from "@/pages/AboutPage";
import { HelpPage } from "@/pages/HelpPage";
import { BetaGate } from "@/components/BetaGate";
import { PlanGate } from "@/components/PlanGate";
import { GuestPurchaseRecovery, GuestPurchaseActivation } from "@/components/GuestPurchaseActivation";
import { DashboardHome } from "@/pages/dashboard/DashboardHome";
import { Credits } from "@/pages/dashboard/Credits";
import { Billing } from "@/pages/dashboard/Billing";
import { Settings } from "@/pages/dashboard/Settings";
import { Projects } from "@/pages/dashboard/Projects";
import { History } from "@/pages/dashboard/History";

const FindProducts = lazy(() => import("@/pages/dashboard/FindProducts").then((m) => ({ default: m.FindProducts })));
const ValidateProducts = lazy(() => import("@/pages/dashboard/ValidateProducts").then((m) => ({ default: m.ValidateProducts })));
const CreateCampaign = lazy(() => import("@/pages/dashboard/CreateCampaign").then((m) => ({ default: m.CreateCampaign })));
const CreateContent = lazy(() => import("@/pages/dashboard/CreateContent").then((m) => ({ default: m.CreateContent })));
const CreativeGenerator = lazy(() => import("@/pages/dashboard/CreativeGenerator").then((m) => ({ default: m.CreativeGenerator })));
const VideoScripts = lazy(() => import("@/pages/dashboard/VideoScripts").then((m) => ({ default: m.VideoScripts })));
const Analytics = lazy(() => import("@/pages/dashboard/Analytics").then((m) => ({ default: m.Analytics })));
const SavedPrompts = lazy(() => import("@/pages/dashboard/SavedPrompts").then((m) => ({ default: m.SavedPrompts })));
const Referral = lazy(() => import("@/pages/dashboard/Referral").then((m) => ({ default: m.Referral })));
const Trash = lazy(() => import("@/pages/dashboard/Trash").then((m) => ({ default: m.Trash })));
const ProjectDetail = lazy(() => import("@/pages/dashboard/ProjectDetail").then((m) => ({ default: m.ProjectDetail })));
const MercadoLivre = lazy(() => import("@/pages/dashboard/MercadoLivre").then((m) => ({ default: m.MercadoLivre })));
const Shopee = lazy(() => import("@/pages/dashboard/Shopee").then((m) => ({ default: m.Shopee })));
const TikTok = lazy(() => import("@/pages/dashboard/TikTok").then((m) => ({ default: m.TikTok })));
const Hotmart = lazy(() => import("@/pages/dashboard/Hotmart").then((m) => ({ default: m.Hotmart })));
const Kiwify = lazy(() => import("@/pages/dashboard/Kiwify").then((m) => ({ default: m.Kiwify })));
const Facebook = lazy(() => import("@/pages/dashboard/Facebook").then((m) => ({ default: m.Facebook })));
const Instagram = lazy(() => import("@/pages/dashboard/Instagram").then((m) => ({ default: m.Instagram })));
const CreateAd = lazy(() => import("@/pages/dashboard/CreateAd").then((m) => ({ default: m.CreateAd })));

const AdminPushPage = lazy(() => import("@/pages/admin/AdminPushPage"));
const AdminOverview = lazy(() => import("@/pages/admin/AdminOverview").then((m) => ({ default: m.AdminOverview })));
const AdminUserAudit = lazy(() => import("@/pages/admin/AdminUserAudit").then((m) => ({ default: m.AdminUserAudit })));
const AdminPaymentEvents = lazy(() => import("@/pages/admin/AdminPaymentEvents").then((m) => ({ default: m.AdminPaymentEvents })));
const AdminUsers = lazy(() => import("@/pages/admin/AdminUsers").then((m) => ({ default: m.AdminUsers })));
const AdminAiCosts = lazy(() => import("@/pages/admin/AdminAiCosts").then((m) => ({ default: m.AdminAiCosts })));
const AdminAnalytics = lazy(() => import("@/pages/admin/AdminAnalytics").then((m) => ({ default: m.AdminAnalytics })));
const AdminActivity = lazy(() => import("@/pages/admin/AdminActivity").then((m) => ({ default: m.AdminActivity })));
const AdminWaitlist = lazy(() => import("@/pages/admin/AdminWaitlist").then((m) => ({ default: m.AdminWaitlist })));
const AdminFeedback = lazy(() => import("@/pages/admin/AdminFeedback").then((m) => ({ default: m.AdminFeedback })));
const AdminInstagram = lazy(() => import("@/pages/admin/AdminInstagram").then((m) => ({ default: m.AdminInstagram })));
const AdminFacebook = lazy(() => import("@/pages/admin/AdminFacebook").then((m) => ({ default: m.AdminFacebook })));
const AdminShopee = lazy(() => import("@/pages/admin/AdminShopee").then((m) => ({ default: m.AdminShopee })));
const AdminMercadoLivre = lazy(() => import("@/pages/admin/AdminMercadoLivre").then((m) => ({ default: m.AdminMercadoLivre })));
const AdminHotmart = lazy(() => import("@/pages/admin/AdminHotmart").then((m) => ({ default: m.AdminHotmart })));
const AdminKiwify = lazy(() => import("@/pages/admin/AdminKiwify").then((m) => ({ default: m.AdminKiwify })));
const AdminIntegrations = lazy(() => import("@/pages/admin/AdminIntegrations").then((m) => ({ default: m.AdminIntegrations })));
const AdminTrash = lazy(() => import("@/pages/admin/AdminTrash").then((m) => ({ default: m.AdminTrash })));
const AdminTikTok = lazy(() => import("@/pages/admin/AdminTikTok").then((m) => ({ default: m.AdminTikTok })));
const AdminApiConfig = lazy(() => import("@/pages/admin/AdminApiConfig").then((m) => ({ default: m.AdminApiConfig })));
const AdminHealth = lazy(() => import("@/pages/admin/AdminHealth").then((m) => ({ default: m.AdminHealth })));
const AdminWebhooks = lazy(() => import("@/pages/admin/AdminWebhooks").then((m) => ({ default: m.AdminWebhooks })));

function PageLoader() {
  return <div className="flex items-center justify-center min-h-[40vh]"><div className="w-9 h-9 rounded-full border-2 border-primary/20 border-t-primary animate-spin" /></div>;
}

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false, staleTime: 30_000 } },
});

const clerkPubKey = (import.meta.env.VITE_CLERK_PUBLISHABLE_KEY as string)?.replace(/\.+$/, "");
const clerkProxyUrl = import.meta.env.VITE_CLERK_PROXY_URL;
const basePath = import.meta.env.BASE_URL.replace(/\/$/, "");
captureRegistrationSource();

function stripBase(path: string): string {
  return basePath && path.startsWith(basePath) ? path.slice(basePath.length) || "/" : path;
}

if (!clerkPubKey) throw new Error("Missing VITE_CLERK_PUBLISHABLE_KEY");

const clerkAppearance = {
  theme: shadcn,
  cssLayerName: "clerk",
  options: { logoPlacement: "inside" as const, logoLinkUrl: basePath || "/", logoImageUrl: `${window.location.origin}${basePath}/logo.svg` },
  variables: {
    colorPrimary: "#C9A84C", colorForeground: "#fafafa", colorMutedForeground: "#71717a", colorDanger: "#ef4444",
    colorBackground: "#111111", colorInput: "#0a0a0a", colorInputForeground: "#fafafa", colorNeutral: "#3f3f46",
    fontFamily: "Inter, sans-serif", borderRadius: "0.5rem",
  },
  elements: {
    rootBox: "w-full flex justify-center", cardBox: "bg-[#111111] border border-white/10 rounded-xl w-[440px] max-w-full overflow-hidden shadow-2xl",
    card: "!shadow-none !border-0 !bg-transparent !rounded-none", footer: "!shadow-none !border-0 !bg-transparent !rounded-none",
    headerTitle: "text-white font-bold", headerSubtitle: "text-zinc-400", socialButtonsBlockButtonText: "text-white",
    formFieldLabel: "text-zinc-300 text-sm", footerActionLink: "text-[#C9A84C] hover:text-[#E8C96A]", footerActionText: "text-zinc-500",
    dividerText: "text-zinc-600", identityPreviewEditButton: "text-[#C9A84C]", formFieldSuccessText: "text-emerald-400",
    alertText: "text-white", logoBox: "flex justify-center py-2", logoImage: "h-10 w-10",
    socialButtonsBlockButton: "border border-white/10 bg-white/5 hover:bg-white/10 transition-colors",
    formButtonPrimary: "bg-[#C9A84C] hover:bg-[#b8943e] text-black font-semibold transition-colors",
    formFieldInput: "bg-[#0a0a0a] border-white/10 text-white", footerAction: "bg-[#0d0d0d] border-t border-white/5",
    dividerLine: "bg-white/10", alert: "bg-red-950/30 border border-red-500/20", otpCodeFieldInput: "bg-[#0a0a0a] border-white/10 text-white",
    formFieldRow: "gap-2", main: "gap-4",
  },
};

function SignInCallbackPage() {
  const [location] = useLocation();
  return location.includes("/sso-callback") ? <AuthenticateWithRedirectCallback /> : <SignInPage />;
}

function SignUpCallbackPage() {
  const [location] = useLocation();
  return location.includes("/sso-callback") ? <AuthenticateWithRedirectCallback /> : <SignUpPage />;
}

function HomeRedirect() {
  return <><Show when="signed-in"><Redirect to="/dashboard" /></Show><Show when="signed-out"><LandingPage /></Show></>;
}

function ProtectedOnboarding() {
  return <><Show when="signed-in"><Redirect to="/dashboard/billing" /></Show><Show when="signed-out"><Redirect to="/sign-up" /></Show></>;
}

function ProtectedDashboard() {
  return <>
    <Show when="signed-in"><BetaGate><SidebarLayout><PlanGate><Suspense fallback={<PageLoader />}><Switch>
      <Route path="/dashboard" component={DashboardHome} />
      <Route path="/dashboard/find-products" component={FindProducts} />
      <Route path="/dashboard/validate-products" component={ValidateProducts} />
      <Route path="/dashboard/create-campaign" component={CreateCampaign} />
      <Route path="/dashboard/create-content" component={CreateContent} />
      <Route path="/dashboard/creative-generator" component={CreativeGenerator} />
      <Route path="/dashboard/video-scripts" component={VideoScripts} />
      <Route path="/dashboard/projects/:id" component={ProjectDetail} />
      <Route path="/dashboard/projects" component={Projects} />
      <Route path="/dashboard/history" component={History} />
      <Route path="/dashboard/credits" component={Credits} />
      <Route path="/dashboard/billing" component={Billing} />
      <Route path="/dashboard/settings" component={Settings} />
      <Route path="/dashboard/analytics" component={Analytics} />
      <Route path="/dashboard/prompts" component={SavedPrompts} />
      <Route path="/dashboard/referral" component={Referral} />
      <Route path="/dashboard/trash" component={Trash} />
      <Route path="/dashboard/mercado-livre" component={MercadoLivre} />
      <Route path="/dashboard/shopee" component={Shopee} />
      <Route path="/dashboard/tiktok" component={TikTok} />
      <Route path="/dashboard/hotmart" component={Hotmart} />
      <Route path="/dashboard/kiwify" component={Kiwify} />
      <Route path="/dashboard/facebook" component={Facebook} />
      <Route path="/dashboard/instagram" component={Instagram} />
      <Route path="/dashboard/create-ad" component={CreateAd} />
      <Route component={NotFound} />
    </Switch></Suspense></PlanGate></SidebarLayout></BetaGate></Show>
    <Show when="signed-out"><Redirect to="/" /></Show>
  </>;
}

function ProtectedAdmin() {
  return <>
    <Show when="signed-in"><AdminGuard><AdminLayout><Suspense fallback={<PageLoader />}><Switch>
      <Route path="/admin" component={AdminOverview} />
      <Route path="/admin/alertas" component={AdminPushPage} />
      <Route path="/admin/alertas/" component={AdminPushPage} />
      <Route path="/admin/users" component={AdminUsers} />
      <Route path="/admin/payments" component={AdminPaymentEvents} />
      <Route path="/admin/audit" component={AdminUserAudit} />
      <Route path="/admin/analytics/costs" component={AdminAiCosts} />
      <Route path="/admin/analytics" component={AdminAnalytics} />
      <Route path="/admin/activity" component={AdminActivity} />
      <Route path="/admin/waitlist" component={AdminWaitlist} />
      <Route path="/admin/feedback" component={AdminFeedback} />
      <Route path="/admin/integrations" component={AdminIntegrations} />
      <Route path="/admin/instagram" component={AdminInstagram} />
      <Route path="/admin/facebook" component={AdminFacebook} />
      <Route path="/admin/shopee" component={AdminShopee} />
      <Route path="/admin/mercado-livre" component={AdminMercadoLivre} />
      <Route path="/admin/hotmart" component={AdminHotmart} />
      <Route path="/admin/kiwify" component={AdminKiwify} />
      <Route path="/admin/trash" component={AdminTrash} />
      <Route path="/admin/tiktok" component={AdminTikTok} />
      <Route path="/admin/api-config" component={AdminApiConfig} />
      <Route path="/admin/health" component={AdminHealth} />
      <Route path="/admin/webhooks" component={AdminWebhooks} />
      <Route component={NotFound} />
    </Switch></Suspense></AdminLayout></AdminGuard></Show>
    <Show when="signed-out"><Redirect to="/" /></Show>
  </>;
}

function ClerkQueryInvalidator() {
  const { addListener } = useClerk();
  const qc = useQueryClient();
  const prevUserIdRef = useRef<string | null | undefined>(undefined);
  useEffect(() => addListener(({ user }) => {
    const userId = user?.id ?? null;
    if (prevUserIdRef.current !== undefined && prevUserIdRef.current !== userId) qc.clear();
    prevUserIdRef.current = userId;
  }), [addListener, qc]);
  return null;
}

const BLOCKED_MSG = "Acesso bloqueado. Entre em contato com o suporte.";
const clerkLocalization = {
  ...ptBR,
  unstable__errors: {
    ...(ptBR.unstable__errors ?? {}), not_allowed_access: BLOCKED_MSG, banned_user: BLOCKED_MSG, user_locked: BLOCKED_MSG,
    user_banned: BLOCKED_MSG, form_identifier_exists: "E-mail já cadastrado. Utilize Fazer Login.",
    form_identifier_not_found: "Usuário não encontrado. Crie sua conta.", form_password_incorrect: "E-mail ou senha inválidos.",
    form_param_nil: "E-mail ou senha inválidos.",
  },
};

function BannedUserGuard() {
  const { addListener } = useClerk();
  const [blocked, setBlocked] = useState(false);
  useEffect(() => addListener(({ session }) => {
    if (session && (session as { status?: string }).status === "revoked") setBlocked(true);
  }), [addListener]);
  if (!blocked) return null;
  return <div role="alert" className="fixed inset-0 z-[9999] bg-[#0a0a0a] flex flex-col items-center justify-center gap-6 px-4">
    <p className="text-base font-semibold text-white">Acesso bloqueado.</p>
    <p className="text-sm text-zinc-400">Entre em contato com o suporte.</p>
    <button onClick={() => { setBlocked(false); window.location.href = basePath || "/"; }} className="text-xs text-zinc-500 underline">Voltar ao início</button>
  </div>;
}

function ClerkProviderWithRoutes() {
  const [location, setLocation] = useLocation();
  return <ClerkProvider
    publishableKey={clerkPubKey}
    proxyUrl={clerkProxyUrl}
    appearance={clerkAppearance}
    signInUrl={`${basePath}/sign-in`}
    signUpUrl={`${basePath}/sign-up`}
    signInFallbackRedirectUrl={`${window.location.origin}${basePath}/dashboard/billing`}
    signUpFallbackRedirectUrl={`${window.location.origin}${basePath}/dashboard/billing`}
    localization={clerkLocalization}
    routerPush={(to) => setLocation(stripBase(to))}
    routerReplace={(to) => setLocation(stripBase(to), { replace: true })}
  >
    <QueryClientProvider client={queryClient}><TooltipProvider>
      <ClerkQueryInvalidator />
      <RegistrationAttribution />
      <BannedUserGuard />
      <GuestPurchaseRecovery />
      <ErrorBoundary resetKey={location}><Switch>
        <Route path="/" component={HomeRedirect} />
        <Route path="/sign-in/*?" component={SignInCallbackPage} />
        <Route path="/sign-up/*?" component={SignUpCallbackPage} />
        <Route path="/onboarding/*?" component={ProtectedOnboarding} />
        <Route path="/commercial/activate" component={GuestPurchaseActivation} />
        <Route path="/dashboard/*?" component={ProtectedDashboard} />
        <Route path="/admin/*?" component={ProtectedAdmin} />
        <Route path="/terms" component={TermsPage} />
        <Route path="/privacy" component={PrivacyPage} />
        <Route path="/about" component={AboutPage} />
        <Route path="/help" component={HelpPage} />
        <Route component={NotFound} />
      </Switch></ErrorBoundary>
      <Toaster />
    </TooltipProvider></QueryClientProvider>
  </ClerkProvider>;
}

function App() {
  const splashNeeded = (() => {
    const currentPath = stripBase(window.location.pathname);
    if (currentPath.startsWith("/dashboard") || currentPath.startsWith("/admin")) return false;
    try {
      if (sessionStorage.getItem("iattom_splash_seen")) return false;
      sessionStorage.setItem("iattom_splash_seen", "1");
      return true;
    } catch { return true; }
  })();
  const [isLoading, setIsLoading] = useState(splashNeeded);
  const [showContent, setShowContent] = useState(!splashNeeded);
  useEffect(() => {
    if (!isLoading) return;
    const timer = setTimeout(() => setIsLoading(false), 3000);
    return () => clearTimeout(timer);
  }, [isLoading]);
  return <WouterRouter base={basePath}>
    <AnimatePresence mode="wait" onExitComplete={() => setShowContent(true)}>{isLoading && <LoadingScreen key="loading" />}</AnimatePresence>
    <div style={!showContent ? { visibility: "hidden", position: "fixed", inset: 0, overflow: "hidden", pointerEvents: "none" } : undefined} aria-hidden={!showContent}>
      <ClerkProviderWithRoutes />
    </div>
  </WouterRouter>;
}

export default App;
