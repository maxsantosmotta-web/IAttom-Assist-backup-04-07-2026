import test from "node:test";
import assert from "node:assert/strict";
import {classifyRegistrationSource} from "../src/lib/registrationSource.ts";
const root="https://iattomassist.com.br/";
test("tagged sources use approved labels, including store and email",()=>{
 assert.equal(classifyRegistrationSource(root+"?utm_source=google_play",""),"Google Play Store");
 assert.equal(classifyRegistrationSource(root+"?utm_source=brevo",""),"E-mail marketing");
 assert.equal(classifyRegistrationSource(root+"?utm_source=direct",""),"Acesso direto");
});
test("referrers do not confuse Google authentication with Google search",()=>{
 assert.equal(classifyRegistrationSource(root,"https://accounts.google.com/"),null);
 assert.equal(classifyRegistrationSource(root,"https://www.google.com.br/search?q=test"),"Pesquisa Google");
 assert.equal(classifyRegistrationSource(root,"https://play.google.com/store/apps/details"),"Google Play Store");
 assert.equal(classifyRegistrationSource(root,"https://instagram.com.evil.invalid/"),"Outros");
 assert.equal(classifyRegistrationSource(root,""),null);
 assert.equal(classifyRegistrationSource(root+"sign-up/sso-callback?utm_source=google",""),null);
});
