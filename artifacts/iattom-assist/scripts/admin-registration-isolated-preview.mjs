// Test-only server. Never deploy this branch to the official frontend.
import fs from "node:fs";
import path from "node:path";
import http from "node:http";
import { fileURLToPath } from "node:url";

const app = fileURLToPath(new URL("../", import.meta.url));
const preview = path.join(app, "src", "__admin_registration_preview");
const out = path.join(app, "dist-admin-registration-preview");
if (process.argv.includes("--build")) {
  const { build } = await import("vite");
  const { default: react } = await import("@vitejs/plugin-react");
  const { default: tailwindcss } = await import("@tailwindcss/vite");
  fs.mkdirSync(preview, { recursive: true });
  fs.writeFileSync(path.join(preview, "clerk.ts"), 'const auth = { getToken: async () => null }; export function useAuth() { return auth; } export function useUser(){return {user:{firstName:"Cliente teste"},isLoaded:true};}');
  fs.writeFileSync(path.join(preview, "access.ts"), 'export function useUserAccess(){return {planName:"PREMIUM"};}');
  fs.writeFileSync(path.join(preview, "api.ts"), `
import {useMemo} from "react";
const users = [
  {id:1,clerkId:"fake1",name:"Cliente Demonstração",email:"cliente@example.invalid",role:"user",plan:"free",planSelected:true,credits:100,extraCredits:0,projectCount:2,actionCount:3,createdAt:"2026-12-30T17:35:00Z",banned:false},
  {id:2,clerkId:"fake2",name:"Cliente teste",email:"teste@example.invalid",role:"user",plan:"business",planSelected:true,credits:450,extraCredits:0,projectCount:5,actionCount:10,createdAt:"2026-12-30T02:59:00Z",banned:false},
  {id:3,clerkId:"fake3",name:"Admin teste",email:"admin@example.invalid",role:"admin",plan:"free",planSelected:false,credits:0,extraCredits:0,projectCount:0,actionCount:0,createdAt:null,banned:false}
];
const refetch = async () => {};
export const getListAdminUsersQueryKey = (params?:unknown) => ["preview-only",params];
export function useListAdminUsers(params:any) {
  const data=useMemo(()=>{const filtered=users.filter(u=>(!params?.search||(u.name+" "+u.email).toLowerCase().includes(params.search.toLowerCase()))&&(!params?.plan||u.plan===params.plan)&&(!params?.role||u.role===params.role));return {users:filtered,total:filtered.length};},[params?.search,params?.plan,params?.role]);
  return {data,isLoading:false,isFetching:false,refetch};
}
export const getListHistoryQueryKey = () => ["preview-history"];
export const getListAdminActivityQueryKey = () => ["preview-activity"];
export function useGetDashboardSummary(){ return {data:{totalProjects:5,activeProjects:2,completedProjects:3,totalActions:12},isLoading:false,isFetching:false,refetch}; }
export function useListHistory(){return {data:[]};}
export function useListAdminActivity(){return {data:[],isLoading:false,isFetching:false,refetch};}
export function useUpdateAdminUser(){return {mutate:(_data:any,options:any)=>options?.onError?.(),isPending:false};}
`);
  fs.writeFileSync(path.join(preview,"main.tsx"), `
import {createRoot} from "react-dom/client";
import {QueryClient,QueryClientProvider} from "@tanstack/react-query";
import {TooltipProvider} from "@/components/ui/tooltip";
import {Toaster} from "@/components/ui/toaster";
import {AdminUsers} from "@/pages/admin/AdminUsers";
import {DashboardHome} from "@/pages/dashboard/DashboardHome";
import {AdminActivity} from "@/pages/admin/AdminActivity";
import AdminManagementPreview from "../../scripts/admin-management-preview";
import "../index.css";
window.fetch=async(input,init)=>{
  const req=new URL(typeof input==="string"?input:input instanceof URL?input.href:input.url,location.origin);
  const method=init?.method??(input instanceof Request?input.method:"GET");
  if(req.origin===location.origin&&req.pathname==="/api/admin/deleted-users"&&method==="GET")return new Response("[]",{headers:{"content-type":"application/json"}});
  if(req.origin===location.origin&&method==="GET"&&req.pathname==="/api/admin/analytics")return Response.json({featureUsage:[{name:"creative",count:12},{name:"video_effect",count:7},{name:"video_script",count:4},{name:"campaign",count:3}]});
  if(req.origin===location.origin&&method==="GET"&&req.pathname==="/api/admin/activity-summary")return Response.json({today:3,last7Days:9,last30Days:26,daily14:[]});
  return new Response('{"error":"Ambiente de teste: operação bloqueada"}' ,{status:403,headers:{"content-type":"application/json"}});
};
const client=new QueryClient();
const screen=new URLSearchParams(location.search).get("screen");
const Screen=screen==="management"?AdminManagementPreview:screen==="dashboard"?DashboardHome:screen==="activity"?AdminActivity:AdminUsers;
document.addEventListener("click",(event)=>{const link=(event.target as HTMLElement)?.closest("a"); if(link&&link.getAttribute("href")?.startsWith("/dashboard"))event.preventDefault();},true);
createRoot(document.getElementById("root")!).render(<QueryClientProvider client={client}><TooltipProvider><header className="border-b border-white/10 p-4 text-primary font-semibold">IAttom Assist · Prévia isolada (dados fictícios)</header><main className="mx-auto w-full max-w-7xl p-4 sm:p-8 min-w-0"><nav className="flex flex-wrap gap-2 mb-6 text-sm"><a className="rounded border border-primary/30 px-3 py-2 text-primary font-semibold" href="/?screen=management">Novos controles administrativos</a><a className="rounded border border-primary/30 px-3 py-2" href="/?screen=users">Cadastro e Hora</a><a className="rounded border border-primary/30 px-3 py-2" href="/?screen=dashboard">Painel do usuário</a><a className="rounded border border-primary/30 px-3 py-2" href="/?screen=activity">Métricas administrativas</a></nav><Screen/></main><Toaster/></TooltipProvider></QueryClientProvider>);
`);
  const html=path.join(app,"admin-registration-preview.html");
  fs.writeFileSync(html,'<!doctype html><html lang="pt-BR" class="dark"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>IAttom Assist - teste isolado</title></head><body><div id="root"></div><script type="module" src="/src/__admin_registration_preview/main.tsx"></script></body></html>');
  await build({root:app,configFile:false,envFile:false,publicDir:false,plugins:[react(),tailwindcss()],resolve:{alias:[{find:/^@clerk\/react$/,replacement:path.join(preview,"clerk.ts")},{find:/^@workspace\/api-client-react$/,replacement:path.join(preview,"api.ts")},{find:/^@\/hooks\/useUserAccess$/,replacement:path.join(preview,"access.ts")},{find:"@",replacement:path.join(app,"src")}]},build:{outDir:out,emptyOutDir:true,rollupOptions:{input:html}}});
  console.log("ISOLATED_ADMIN_PREVIEW_BUILD_OK");
} else {
  const mime={".html":"text/html; charset=utf-8",".js":"text/javascript; charset=utf-8",".css":"text/css; charset=utf-8",".svg":"image/svg+xml",".woff2":"font/woff2"};
  http.createServer((req,res)=>{
    res.setHeader("Content-Security-Policy","default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
    res.setHeader("X-Robots-Tag","noindex, nofollow");
    res.setHeader("Cache-Control","no-store");
    if(!["GET","HEAD"].includes(req.method)){res.writeHead(405);return res.end();}
    const url=new URL(req.url,"http://localhost");
    const name=url.pathname==="/"?"admin-registration-preview.html":url.pathname.slice(1);
    const file=path.resolve(out,name);
    if(!file.startsWith(out+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);return res.end("Rota de teste inexistente");}
    res.setHeader("Content-Type",mime[path.extname(file)]||"application/octet-stream");
    if(req.method==="HEAD")return res.end();
    fs.createReadStream(file).pipe(res);
  }).listen(Number(process.env.PORT||8080),"0.0.0.0",()=>console.log("Isolated static preview ready; no backend or Clerk connection."));
}

