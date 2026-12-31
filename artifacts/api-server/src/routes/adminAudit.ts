import { Router, type IRouter } from "express";
import { sql } from "drizzle-orm";
import { db } from "@workspace/db";
import { requireAdmin } from "../middlewares/requireAdmin.js";
const router:IRouter=Router();
router.get("/admin/management/audit",requireAdmin,async(req,res):Promise<void>=>{
  res.setHeader("Cache-Control","private, no-store");
  const action=typeof req.query.action==="string"?req.query.action:"";
  const actions=["user_edit","credit_adjustment","balance_override"];
  if(action&&!actions.includes(action)){res.status(400).json({error:"Ação inválida"});return;}
  const offset=Math.max(0,Math.min(10000,Number.parseInt(String(req.query.offset??0),10)||0));
  try {
    const result=await db.execute(sql`SELECT a.id::text AS id,a.created_at,a.actor_id,a.target_id,a.action,a.before_state,a.after_state,
        CASE WHEN actor.email NOT ILIKE '%@deleted.iattom.invalid' THEN coalesce(actor.name,actor.email) END AS actor_name,
        CASE WHEN target.email NOT ILIKE '%@deleted.iattom.invalid' THEN coalesce(target.name,target.email) END AS target_name
      FROM iattom_admin_audit.user_change a
      LEFT JOIN public.users actor ON actor.id=a.actor_id
      LEFT JOIN public.users target ON target.id=a.target_id
      WHERE (${action}='' OR a.action=${action})
      ORDER BY a.created_at DESC,a.id DESC OFFSET ${offset} LIMIT 51`);
    res.json({rows:result.rows.slice(0,50),hasMore:result.rows.length>50,coverage:"Alterações efetivadas de função, plano e saldos feitas por administradores após ativação da auditoria."});
  }catch(err){req.log.error({err},"Administrative audit unavailable");res.status(503).json({error:"Auditoria indisponível ou não ativada."});}
});
export default router;
