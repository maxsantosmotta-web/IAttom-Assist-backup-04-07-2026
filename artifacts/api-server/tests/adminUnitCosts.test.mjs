import test from 'node:test';import assert from 'node:assert/strict';import {summarizeUnitCosts,validRate} from '../src/lib/adminUnitCosts.ts';
const d=(feature,n,balance_type='general',video_effect=false)=>({feature,n,balance_type,video_effect});
test('one/three image quantities, prompts, help, video with effect and unknown rates',()=>{
 const r=summarizeUnitCosts([d('creativeImage1',2,'creative'),d('creativeImage3',3,'creative'),d('prompt_creation',4),d('iattom_help',2),d(null,1,'video',true),d('product_discovery',2),d('unmapped',1)],[]);
 assert.equal(r.rows.find(x=>x.id==='image').quantity,11);assert.equal(r.rows.find(x=>x.id==='image').totalMicros,10670000);assert.equal(r.rows.find(x=>x.id==='prompt_creation').quantity,4);assert.equal(r.unknownDebits,1);assert.equal(r.complete,false);assert.equal(r.knownMicros,10718000);assert.deepEqual(r.missing,['prompt_creation','iattom_help','video_effect']);
});
test('configured rate overrides historical; zero is explicit; null remains unknown',()=>{
 const r=summarizeUnitCosts([d('prompt_creation',3),d('image',1),d('iattom_help',2)],[{module:'prompt_creation',unit_micros:5000,updated_at:'2026-12-31',actor_id:1},{module:'iattom_help',unit_micros:0,updated_at:'2026-12-31',actor_id:1}]);
 assert.equal(r.knownMicros,15000);assert.equal(r.unknownDebits,1);assert.equal(r.missing.length,0);assert.equal(validRate('prompt_creation',0),true);assert.equal(validRate('prompt_creation',-1),false);assert.equal(validRate('unmapped',1),false);assert.equal(validRate('image',null),true);
});
