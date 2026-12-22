// Candidato para a API, ainda não montado. Imports relativos ao destino planejado:
// artifacts/api-server/src/routes/adminPush.ts. Mover somente após revisão e build.
import { Router } from "express";
import { clerkClient } from "@clerk/express";
import { pool } from "@workspace/db";
import { requireAdmin, type AdminRequest } from "../middlewares/requireAdmin.js";
import { adminPushReady } from "../lib/adminPush/runtime.js";
import { enroll, deviceId } from "../lib/adminPush/queue.mjs";

const router = Router();
const OWNER = "maxsantosmotta@gmail.com";
router.use("/admin/push", (req,res,next)=>{if(process.env.ADMIN_PUSH_ENABLED!=="true"||!adminPushReady()){res.status(503).json({error:"unavailable"});return;} if(!req.headers.authorization?.startsWith("Bearer ")){res.status(401).json({error:"unauthorized"});return;}next();}, requireAdmin, async (req, res, next) => {
  try {
    if(process.env.ADMIN_PUSH_ENABLED !== "true") {res.status(404).json({error:"unavailable"});return;}
    const id = (req as AdminRequest).clerkUserId;
    const user = await clerkClient.users.getUser(id);
    const email = user.emailAddresses.find(e=>e.id===user.primaryEmailAddressId);
    if (!email || email.emailAddress.trim().toLowerCase() !== OWNER || email.verification?.status !== "verified") {
      res.status(403).json({error:"forbidden"}); return;
    }
    res.setHeader("Cache-Control","no-store");
    next();
  } catch { res.status(503).json({error:"unavailable"}); }
});
router.get("/admin/push/config", async (_req,res) => {
  try {
    const result = await pool.query("SELECT enabled FROM iattom_admin_push.settings WHERE singleton=true");
    const key = process.env.ADMIN_PUSH_VAPID_PUBLIC_KEY;
    res.json({ enabled: !!result.rows[0] && !!key, publicKey:key || null });
  } catch { res.status(503).json({error:"unavailable"}); }
});
router.post("/admin/push/subscribe", async (req,res) => {
  try {
    const client=await pool.connect();
    try {
      await client.query("BEGIN");
      const result=await client.query("SELECT enabled FROM iattom_admin_push.settings WHERE singleton=true FOR UPDATE");
      if(!result.rows[0])throw Error("unavailable");
      await enroll(client,(req as AdminRequest).clerkUserId,req.body);
      if(result.rows[0].enabled!==true){
        await client.query("UPDATE iattom_admin_push.settings SET enabled=true,activated_at=now() WHERE singleton=true");
        await client.query("UPDATE iattom_admin_push.cursor SET through_at=now()");
        await client.query("UPDATE iattom_admin_push.delivery SET status='expired' WHERE status='pending'");
      }
      await client.query("COMMIT");
    }catch(e){await client.query("ROLLBACK").catch(()=>{});throw e}finally{client.release()}
    res.json({ok:true});
  }catch{res.status(400).json({error:"subscription_failed"});}
});
router.post("/admin/push/unsubscribe", async (req,res) => {
  const endpoint=req.body?.endpoint;
  if(typeof endpoint!=="string" || endpoint.length>2048){res.status(400).json({error:"invalid_endpoint"});return;}
  try {
    const id=deviceId({endpoint});
    const client=await pool.connect();
    try{
      await client.query("BEGIN");
      await client.query("SELECT enabled FROM iattom_admin_push.settings WHERE singleton=true FOR UPDATE");
      const result=await client.query("UPDATE iattom_admin_push.device SET enabled=false WHERE device_id=$1 AND owner_clerk_id=$2",[id,(req as AdminRequest).clerkUserId]);
      if(result.rowCount)await client.query("UPDATE iattom_admin_push.delivery SET status='expired' WHERE device_id=$1 AND status='pending'",[id]);
      await client.query("UPDATE iattom_admin_push.settings SET enabled=false WHERE singleton=true AND NOT EXISTS(SELECT 1 FROM iattom_admin_push.device WHERE enabled=true)");
      await client.query("COMMIT");
    }catch(e){await client.query("ROLLBACK").catch(()=>{});throw e}finally{client.release()}
    res.json({ok:true});
  }catch{res.status(503).json({error:"unavailable"});}
});
export default router;
