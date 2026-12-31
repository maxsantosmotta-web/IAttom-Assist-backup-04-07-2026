import {useState} from "react";
import {useAuth} from "@clerk/react";
import {useQuery} from "@tanstack/react-query";
import {RefreshCw} from "lucide-react";
import {Button} from "@/components/ui/button";
import {Card} from "@/components/ui/card";
import {Select,SelectContent,SelectItem,SelectTrigger,SelectValue} from "@/components/ui/select";
const BASE=import.meta.env.BASE_URL.replace(/\/$/,"");
const actions:Record<string,string>={user_edit:"Edição de usuário",credit_adjustment:"Ajuste de créditos",balance_override:"Definição de saldos"};
const fields:Record<string,string>={role:"Função",plan:"Plano",planSelected:"Plano selecionado",credits:"Créditos do plano",extraCredits:"Créditos extras",creativeCredits:"Saldo de imagens do plano (créditos)",extraCreativeCredits:"Saldo extra de imagens (créditos)",videoBalance:"Saldo de vídeos"};
const plans:Record<string,string>={free:"FREE",pro:"START",business:"PREMIUM",agency:"PRO"};
type State=Record<string,string|number|boolean|null>;
type Row={id:string;created_at:string;actor_id:number;target_id:number;actor_name?:string|null;target_name?:string|null;action:string;before_state:State;after_state:State};
function format(key:string,value:State[string]){
  if(value===null||value===undefined)return "—";
  if(key==="plan")return plans[String(value)]??String(value);
  if(key==="role")return value==="admin"?"Administrador":"Usuário";
  if(typeof value==="boolean")return value?"Sim":"Não";
  return typeof value==="number"?value.toLocaleString("pt-BR"):String(value);
}
export function AdminUserAudit(){
  const {getToken}=useAuth();
  const [action,setAction]=useState("all");
  const [page,setPage]=useState(0);
  const q=useQuery({queryKey:["admin-user-audit",action,page],queryFn:async({signal})=>{
    const token=await getToken();if(!token)throw new Error("Sessão indisponível");
    const params=new URLSearchParams({offset:String(page*50),...(action!=="all"?{action}:{})});
    const res=await fetch(BASE+"/api/admin/management/audit?"+params,{headers:{Authorization:"Bearer "+token},signal,cache:"no-store"});
    if(!res.ok)throw new Error("Auditoria indisponível");
    return res.json() as Promise<{rows:Row[];hasMore:boolean;coverage:string}>;
  },retry:false});
  return <div className="space-y-6 min-w-0 w-full"><div className="flex flex-wrap justify-between items-start gap-3"><div><p className="text-xs text-primary uppercase tracking-widest mb-1">Gerenciamento</p><h2 className="text-2xl font-bold text-white">Auditoria administrativa</h2><p className="text-sm text-muted-foreground mt-1">Alterações efetivadas de planos, funções e saldos.</p></div><Button size="sm" variant="outline" disabled={q.isFetching} onClick={()=>void q.refetch()} className="gap-2"><RefreshCw className={q.isFetching?"w-4 h-4 animate-spin":"w-4 h-4"}/> Atualizar</Button></div>
  <Select value={action} onValueChange={v=>{setAction(v);setPage(0)}}><SelectTrigger className="w-full sm:w-56 max-w-full" aria-label="Tipo de ação"><SelectValue/></SelectTrigger><SelectContent><SelectItem value="all">Todas as ações auditadas</SelectItem>{Object.entries(actions).map(([k,v])=><SelectItem key={k} value={k}>{v}</SelectItem>)}</SelectContent></Select>
  {q.isError&&<p role="alert" className="text-sm text-amber-300">Auditoria indisponível ou ainda não ativada.</p>}
  <Card className="min-w-0 overflow-hidden bg-[#0d1015] border-white/[0.07]">{q.isPending?<p role="status" className="p-6 text-center text-muted-foreground">Consultando auditoria…</p>:q.isError?<p className="p-6 text-center text-muted-foreground">Dados indisponíveis.</p>:!q.data?.rows.length?<p className="p-6 text-center text-muted-foreground">Nenhuma alteração registrada nesse filtro.</p>:<div className="overflow-x-auto" role="region" aria-label="Registros da auditoria" tabIndex={0}><table className="w-full min-w-[720px] text-sm"><thead className="bg-white/[0.025]"><tr>{["Data e hora","Administrador","Usuário","Ação","Antes → depois"].map(h=><th key={h} className="p-4 text-left text-xs text-muted-foreground">{h}</th>)}</tr></thead><tbody>
  {q.data.rows.map(r=><tr key={r.id} className="border-t border-white/5 align-top"><td className="p-4 whitespace-nowrap">{new Date(r.created_at).toLocaleString("pt-BR",{timeZone:"America/Sao_Paulo"})}</td><td className="p-4">{r.actor_name&&<span className="block">{r.actor_name}</span>}<span className="text-xs text-muted-foreground">#{r.actor_id}</span></td><td className="p-4">{r.target_name&&<span className="block">{r.target_name}</span>}<span className="text-xs text-muted-foreground">#{r.target_id}</span></td><td className="p-4">{actions[r.action]??r.action}</td><td className="p-4 space-y-2">{Object.keys(fields).filter(k=>r.before_state[k]!==r.after_state[k]).map(k=><div key={k}><span className="block text-xs text-muted-foreground">{fields[k]}</span><span className="text-zinc-400">{format(k,r.before_state[k])}</span> → <span className="text-primary">{format(k,r.after_state[k])}</span></div>)}</td></tr>)}
  </tbody></table></div>}</Card>
  <div className="flex flex-wrap items-center justify-center sm:justify-end gap-2"><Button variant="outline" size="sm" disabled={page===0||q.isFetching} onClick={()=>setPage(p=>p-1)}>Anterior</Button><span className="text-sm text-muted-foreground">Página {page+1}</span><Button variant="outline" size="sm" disabled={!q.data?.hasMore||q.isFetching} onClick={()=>setPage(p=>p+1)}>Próxima</Button></div>
  <p className="text-xs text-muted-foreground">Histórico válido a partir da ativação. Nomes atuais são consultados no cadastro; o identificador permanece no histórico. Bloqueios, exclusões e ações externas não fazem parte deste registro.</p></div>
}
