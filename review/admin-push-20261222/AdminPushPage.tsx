import { useState } from "react";
import { useAuth, useUser } from "@clerk/react";

// O servidor precisa validar independentemente: esta checagem apenas oculta a tela.
const OWNER = "maxsantosmotta@gmail.com";
const API = "/api/admin/push";
const SCOPE = "/admin/alertas/";
function publicKey(value: string): Uint8Array<ArrayBuffer> {
  const str = atob(value.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(value.length / 4) * 4, "="));
  return Uint8Array.from(str, c => c.charCodeAt(0));
}
export default function AdminPushPage() {
  const { getToken } = useAuth();
  const { user, isLoaded } = useUser();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  async function api(path: string, body?: unknown) {
    const token = await getToken();
    if (!token) throw new Error("Sessão indisponível. Acesse novamente.");
    const response = await fetch(API + path, {
      method: body === undefined ? "GET" : "POST",
      headers: { Authorization: `Bearer ${token}`, ...(body === undefined ? {} : { "Content-Type": "application/json" }) },
      cache: "no-store",
      ...(body === undefined ? {} : {body: JSON.stringify(body)}),
    });
    if (!response.ok) throw new Error("Alertas indisponíveis ou não autorizados.");
    return response.json();
  }
  async function activate() {
    if (busy) return;
    setBusy(true);
    try {
      if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) throw new Error("Este navegador não suporta alertas push.");
      // Permissão solicitada imediatamente pelo clique, apenas nesta tela.
      if (await Notification.requestPermission() !== "granted") throw new Error("Permissão de notificações não concedida.");
      const config = await api("/config");
      if (!config.enabled || typeof config.publicKey !== "string") throw new Error("Alertas ainda não liberados.");
      const reg = await navigator.serviceWorker.register(SCOPE + "push-sw.js", { scope: SCOPE, updateViaCache: "none" });
      if (reg.scope !== new URL(SCOPE, location.origin).href) throw new Error("Escopo de alertas inválido.");
      const worker = reg.installing || reg.waiting;
      if (!reg.active && worker) await new Promise<void>((resolve,reject) => {
        const timeout = window.setTimeout(() => reject(new Error("Ativação demorou demais.")), 15000);
        const check = () => { if (reg.active || worker.state === "activated") { clearTimeout(timeout); resolve(); } else if (worker.state === "redundant") { clearTimeout(timeout); reject(new Error("Ativação interrompida.")); } };
        worker.addEventListener("statechange", check); check();
      });
      if (!reg.active) throw new Error("Ativação pendente; tente novamente.");
      const subscription = await reg.pushManager.getSubscription() || await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:publicKey(config.publicKey)});
      await api("/subscribe", subscription.toJSON());
      setMessage("Alertas ativados neste aparelho.");
    } catch (e) { setMessage(e instanceof Error ? e.message : "Não foi possível ativar."); }
    finally { setBusy(false); }
  }
  async function disable() {
    if (busy) return;
    setBusy(true);
    try {
      const reg = await navigator.serviceWorker.getRegistration(SCOPE);
      if (reg?.scope === new URL(SCOPE, location.origin).href) {
        const subscription = await reg.pushManager.getSubscription();
        if(subscription){ await api("/unsubscribe",{endpoint:subscription.endpoint}); await subscription.unsubscribe(); }
        await reg.unregister();
      }
      setMessage("Alertas desativados neste aparelho.");
    } catch { setMessage("Não foi possível desativar. Tente novamente."); }
    finally { setBusy(false); }
  }
  if (!isLoaded) return null;
  if (user?.primaryEmailAddress?.emailAddress.toLowerCase() !== OWNER) return <p>Acesso restrito.</p>;
  return <section className="max-w-lg mx-auto p-6 space-y-5"><h1 className="text-2xl font-bold">Notificações administrativas</h1>
    <p>Receba alertas de novos cadastros e pagamentos confirmados neste aparelho.</p>
    <button disabled={busy} onClick={activate} className="w-full rounded-lg bg-primary text-black font-semibold py-3">Ativar neste celular</button>
    <button disabled={busy} onClick={disable} className="w-full rounded-lg border border-primary py-3">Desativar neste celular</button>
    <p role="status" aria-live="polite">{message}</p>
  </section>;
}
