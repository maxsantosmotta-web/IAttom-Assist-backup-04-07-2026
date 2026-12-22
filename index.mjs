import webpush from 'web-push';
import { createLab } from './server.mjs';
const token=process.env.LAB_TOKEN;
const origin=process.env.LAB_PUBLIC_ORIGIN || (process.env.RAILWAY_PUBLIC_DOMAIN && 'https://'+process.env.RAILWAY_PUBLIC_DOMAIN);
const keys=webpush.generateVAPIDKeys();
const server=createLab({token,origin,publicKey:keys.publicKey,send:(subscription,payload)=>webpush.sendNotification(subscription,payload,{TTL:120,timeout:10000,vapidDetails:{subject:'mailto:contato@iattomassist.com.br',...keys}})});
server.listen(Number(process.env.PORT||8080),'0.0.0.0',()=>console.log('Laboratório isolado iniciado.'));
