import { sql } from "drizzle-orm";
import { db } from "@workspace/db";
import type { Request } from "express";
import type { AdminRequest } from "../middlewares/requireAdmin.js";

type Tx=Parameters<Parameters<typeof db.transaction>[0]>[0];
type Action="user_edit"|"credit_adjustment"|"balance_override";
/** Only authenticated admin handlers enter this context; metadata is transaction-local. */
export async function withAdminAudit<T>(req:Request,action:Action,work:(tx:Tx)=>Promise<T>):Promise<T>{
  const actor=(req as AdminRequest).adminUserId;
  if(!Number.isSafeInteger(actor)||actor<=0)throw new Error("Missing authenticated administrative actor");
  return db.transaction(async tx=>{
    // Refuse an unaudited mutation if the migration is missing or the trigger is disabled.
    const state=await tx.execute(sql`SELECT EXISTS (
      SELECT 1 FROM pg_catalog.pg_trigger
      WHERE tgrelid='public.users'::regclass AND tgname='iattom_admin_user_change' AND tgenabled IN ('O','A')
      AND NOT tgisinternal
    ) AND to_regclass('iattom_admin_audit.user_change') IS NOT NULL AS ready`);
    if(state.rows[0]?.ready!==true)throw new Error("Administrative audit migration not ready");
    await tx.execute(sql`SELECT set_config('iattom.admin_actor_id',${String(actor)},true), set_config('iattom.admin_action',${action},true)`);
    return work(tx);
  });
}
