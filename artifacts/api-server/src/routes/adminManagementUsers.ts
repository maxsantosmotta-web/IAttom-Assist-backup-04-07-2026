import { Router, type IRouter } from "express";
import { clerkClient } from "@clerk/express";
import { and, desc, eq, ilike, notIlike, or, type SQL } from "drizzle-orm";
import { db, users, adminRegistrationSource } from "@workspace/db";
import { requireAdmin } from "../middlewares/requireAdmin.js";
import { formatUser, localDay, userCsv, SOURCES, type AccessRecord } from "../lib/adminManagementUsers.js";

const router: IRouter = Router();
const MAX_USERS = 5000;
const plans = ["free", "pro", "business", "agency"] as const;
const activities = ["Ativo (7 dias)", "Inativo (8–30 dias)", "Inativo (+30 dias)", "Sem registro"];
function validDay(day: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return false;
  const parsed = new Date(day+"T00:00:00Z");
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0,10)===day;
}
// Additive read-only endpoint, separate from the existing /admin/users route.
router.get("/admin/management/users", requireAdmin, async (req, res): Promise<void> => {
  const get=(key:string)=>typeof req.query[key]==="string"?req.query[key] as string:"";
  const search=get("search").trim(), plan=get("plan"), source=get("source"), activity=get("activity"), start=get("start"), end=get("end"), role=get("role"), format=get("format");
  if(search.length>200 || (plan&&!plans.includes(plan as typeof plans[number])) || (role&&!["user","admin"].includes(role)) ||
    (source&&!(SOURCES as readonly string[]).includes(source)) || (activity&&!activities.includes(activity)) ||
    (start&&!validDay(start)) || (end&&!validDay(end)) || (start&&end&&start>end) || (format&&format!=="csv")){
    res.status(400).json({error:"Filtros inválidos"}); return;
  }
  res.setHeader("Cache-Control","private, no-store");
  try {
    const conditions:(SQL|undefined)[]=[notIlike(users.email, "%@deleted.iattom.invalid")];
    if(search){const escaped=search.replace(/[\\%_]/g,"\\$&");conditions.push(or(ilike(users.email,"%"+escaped+"%"),ilike(users.name,"%"+escaped+"%")));}
    if(plan)conditions.push(eq(users.plan,plan as typeof plans[number]));
    if(role)conditions.push(eq(users.role,role as "user"|"admin"));
    const records=await db.select({id:users.id,clerkId:users.clerkId,name:users.name,email:users.email,plan:users.plan,planSelected:users.planSelected,role:users.role,createdAt:users.createdAt,recordedSource:adminRegistrationSource.source})
      .from(users).leftJoin(adminRegistrationSource,eq(adminRegistrationSource.clerkUserId,users.clerkId)).where(conditions.length?and(...conditions):undefined).orderBy(desc(users.createdAt),desc(users.id)).limit(MAX_USERS+1);
    if(records.length>MAX_USERS){res.status(422).json({error:"Refine os filtros para consultar até 5000 usuários por vez."});return;}
    const scoped=records.filter(row=>(!start||localDay(row.createdAt)>=start)&&(!end||localDay(row.createdAt)<=end));
    const metadata=new Map<string,AccessRecord>();
    // Existing authentication provider is only queried, never updated. No inference from a purchase or OAuth identity.
    for(let i=0;i<scoped.length;i+=100){
      const ids=scoped.slice(i,i+100).map(row=>row.clerkId);
      const response=await clerkClient.users.getUserList({userId:ids,limit:ids.length});
      for(const user of response.data)metadata.set(user.id,user as unknown as AccessRecord);
    }
    const now=Date.now();
    const filtered=scoped.map(row=>formatUser(row,metadata.get(row.clerkId),now)).filter(row=>(!source||row.source===source)&&(!activity||row.activity===activity));
    if(format==="csv"){
      res.setHeader("Content-Type","text/csv; charset=utf-8");
      res.setHeader("Content-Disposition",'attachment; filename="usuarios.csv"');
      res.send(userCsv(filtered)); return;
    }
    const offset=Math.max(0,Math.min(MAX_USERS,Number.parseInt(get("offset"),10)||0));
    const limit=Math.max(1,Math.min(100,Number.parseInt(get("limit"),10)||50));
    res.json({users:filtered.slice(offset,offset+limit),total:filtered.length,sourceCounts:SOURCES.map(source=>({source,count:filtered.filter(row=>row.source===source).length})),sourceCoverage:"Origem declarada pelo canal de entrada ou registrada anteriormente; sem reconstrução retroativa.",accessCoverage:"Última atividade ou login registrado pelo provedor de autenticação."});
  } catch(err){
    req.log.error({err},"Admin management users read failed");
    res.status(503).json({error:"Não foi possível consultar as informações administrativas. Tente novamente."});
  }
});
export default router;
