import {test} from 'node:test';import assert from 'node:assert/strict';
import handler,{aggregate} from '../api/compositions.js';
const agents=[1,2,3,4,5].map(id=>({id,title:'Agente '+id}));
const results=[{id:10,isFinished:1,forfeitTeamId:null,maps:[{title:'Haven',scores:[{teamId:1,score:13,win:1},{teamId:2,score:5,win:0}]}]}];
const record={matchId:10,agentComposition:'5,3,1,4,2',map:{mapId:3,mapTitle:'Haven',scores:[{teamId:1,score:13,win:1},{teamId:2,score:5,win:0}]}};
const payload=teamId=>({teamId,data:{agentsCompositions:[{agents}],matches:[record,record]}});
test('composições espelhadas agrupam por conjunto, sem duplicar registros',()=>{const r=aggregate(results,[payload(1),payload(2)],'Haven',3);assert.equal(r.covered,2);assert.equal(r.expected,2);assert.equal(r.rows.length,1);assert.equal(r.rows[0].played,2);assert.equal(r.rows[0].won,1);assert.equal(r.rows[0].winRate,50);assert.equal(r.rows[0].teams,2);});
test('exclui dados de outro torneio, mapa, comp incompleta e placar divergente',()=>{
 const p=payload(1);p.data.matches=[{...record,matchId:99},{...record,map:{...record.map,mapId:4}},{...record,map:{...record.map,scores:[{teamId:1,score:9,win:1}]}}];assert.equal(aggregate(results,[p],'Haven',3).covered,0);
 p.data.matches=[record];p.data.agentsCompositions=[{agents:agents.slice(0,4)}];assert.equal(aggregate(results,[p],'Haven',3).covered,0);
});
test('exclui WO e partidas não finalizadas',()=>{assert.equal(aggregate([{...results[0],forfeitTeamId:1}],[payload(1)],'Haven',3).expected,0);assert.equal(aggregate([{...results[0],isFinished:0}],[payload(1)],'Haven',3).covered,0);});
test('consulta exige torneio e mapa específicos',async()=>{const res={status(code){this.code=code;return this},json(){}};await handler({method:'GET',url:'/?event=&map=3'},res);assert.equal(res.code,400);});
