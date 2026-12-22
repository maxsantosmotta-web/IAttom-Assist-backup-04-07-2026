import { pool } from "@workspace/db";
import { clerkClient } from "@clerk/express";
import { GoogleAuth } from "google-auth-library";
import webpush from "web-push";
import { logger } from "../logger.js";
import { getUncachableStripeClient } from "../stripeClient.js";
import schema from "./schema.mjs";
import { pollWindow, stripeReader, clerkReader, googlePlayReader } from "./observer.mjs";
import { buildGoogleOrderVerifier } from "./provider-proof.mjs";
import { deliverOne } from "./queue.mjs";
let ready=false;
export const adminPushReady=()=>ready;
export const sendAdminPush=(subscription:any,payload:string)=>webpush.sendNotification(subscription,payload,{TTL:3600,urgency:"normal",timeout:10000});
export async function startAdminPush(){
  if(process.env.ADMIN_PUSH_ENABLED!=="true"||ready)return;
  const pub=process.env.ADMIN_PUSH_VAPID_PUBLIC_KEY,priv=process.env.ADMIN_PUSH_VAPID_PRIVATE_KEY;
  if(!pub||!priv)throw Error("push_keys_missing");
  webpush.setVapidDetails("mailto:contato@iattomassist.com.br",pub,priv);
  await pool.query(schema);
  await pool.query("INSERT INTO iattom_admin_push.settings(singleton,activated_at,enabled) VALUES(true,now(),false) ON CONFLICT DO NOTHING");
  ready=true;
  logger.info("Admin push ready; enrollment required");
  let polling=false,delivering=false;
  const readStripe=async function*(start:Date,end:Date){const stripe=await getUncachableStripeClient();yield* stripeReader(stripe)(start,end)};
  const readGoogle=async function*(start:Date,end:Date){
    const raw=process.env.GOOGLE_PLAY_SERVICE_ACCOUNT_JSON;
    if(!raw)return;
    const auth=new GoogleAuth({credentials:JSON.parse(raw),scopes:["https://www.googleapis.com/auth/androidpublisher"]});
    const client=await auth.getClient();
    const verify=buildGoogleOrderVerifier(async(url:string)=>(await client.request({url,method:"GET",timeout:10000})).data);
    yield* googlePlayReader(pool,verify)(start,end);
  };
  const sources=[["stripe",readStripe],["clerk",clerkReader(pool,clerkClient)],["google_play",readGoogle]] as const;
  const poll=async()=>{
    if(polling)return;polling=true;
    try{for(const [source,read] of sources){try{await pollWindow({pool,source,read})}catch{logger.warn({source},"Admin push observation postponed")}}}
    finally{polling=false}
  };
  const delivery=async()=>{
    if(delivering)return;delivering=true;
    try{await deliverOne(pool,sendAdminPush)}catch{logger.warn("Admin push delivery postponed")}finally{delivering=false}
  };
  setInterval(()=>void poll(),60000).unref();
  setInterval(()=>void delivery(),15000).unref();
}
