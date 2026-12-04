import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {infer,estimate,teamHistory} from '../src/match-model.js';
const model=JSON.parse(readFileSync(new URL('../data/processed/match-model.json',import.meta.url)));
const snapshot=JSON.parse(readFileSync(new URL('../data/processed/snapshot.json',import.meta.url)));
test('inferência JS reproduz todas as previsões de teste do sklearn',()=>{
 for(const row of model.verification){assert.equal(infer(model,row.x).target,row.predicted);const ha=teamHistory(snapshot.maps,row.a,row.map,row.day),hb=teamHistory(snapshot.maps,row.b,row.map,row.day);ha.values.forEach((v,i)=>assert.ok(Math.abs(v-hb.values[i]-row.x[i])<1e-10));}
});
test('simulação rejeita evento errado, equipe repetida e data do treino',()=>{
 const g=snapshot.maps.at(-1),q={event:model.eventId,team1:g.a,team2:g.b,map:g.map,day:'2024-08-26'};
 assert.throws(()=>estimate(model,snapshot,{...q,event:999}));assert.throws(()=>estimate(model,snapshot,{...q,team2:g.a}));assert.throws(()=>estimate(model,snapshot,{...q,day:model.trainEnd}));
 const a=estimate(model,snapshot,q),b=estimate(model,snapshot,{...q,team1:q.team2,team2:q.team1});assert.deepEqual(a.x,b.x);assert.equal(a.target,b.target);
});
test('dados do mesmo dia e futuros não alteram entradas',()=>{
 const row=model.verification[0],before=teamHistory(snapshot.maps,row.a,row.map,row.day);
 const changed=snapshot.maps.map(g=>g.day>=row.day?{...g,target:1-g.target,score_a:100,score_b:0}:g);
 assert.deepEqual(before,teamHistory(changed,row.a,row.map,row.day));
});
