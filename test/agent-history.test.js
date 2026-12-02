import {test} from 'node:test';
import assert from 'node:assert/strict';
import {normalizeMatch,summarizeAgents} from '../src/agent-history-core.js';
import handler from '../api/player-agents.js';
const scores=[{teamId:1,score:13,win:1},{teamId:2,score:9,win:0}];
const match={id:3,eventId:4,isFinished:1,startTime:'2024-01-01T12:00:00Z',maps:[{title:'Ascent',scores}]};
const player={playerId:7,teamId:1,nickname:'P',agents:[{id:8,title:'Omen'}],averageCombatScore:'220.5'};
const stats={maps:[{mapId:4,title:'Ascent',scores,players:[player]}],allMaps:{players:[player]}};
const response=()=>({code:200,status(c){this.code=c;return this;},json(d){this.data=d;return this;},setHeader(){}});
test('histórico utiliza jogador-mapa, confere placar e ignora allMaps',()=>{
 const {rows}=normalizeMatch(match,stats,4);assert.equal(rows.length,1);assert.equal(rows[0].acs,220.5);
 assert.equal(normalizeMatch(match,stats,5).rows.length,0);
 const wrong=structuredClone(stats);wrong.maps[0].scores[0].score=12;assert.equal(normalizeMatch(match,wrong).rows.length,0);
 assert.equal(normalizeMatch({...match,forfeitTeamId:2},stats).rows.length,0);
});
test('não converte ACS ausente em zero nem atribui vários agentes ao mesmo mapa',()=>{
 for(const acs of [null,undefined,'','abc']){const d=structuredClone(stats);d.maps[0].players[0].averageCombatScore=acs;assert.equal(normalizeMatch(match,d).rows.length,0);}
 const d=structuredClone(stats);d.maps[0].players[0].agents.push({id:9,title:'Sova'});assert.equal(normalizeMatch(match,d).rows.length,0);
});
test('resumo deduplica, separa jogadores e sinaliza amostra pequena',()=>{
 const r=normalizeMatch(match,stats).rows[0];const summary=summarizeAgents([r,r,{...r,matchId:4,acs:100},{...r,playerId:8}],7);
 assert.equal(summary[0].maps,2);assert.equal(summary[0].mean,160.25);assert.equal(summary[0].eligible,false);
});
test('API rejeita consultas amplas e preserva bloqueio da fonte',async()=>{
 let r=response();await handler({method:'GET',url:'/?event=4'},r);assert.equal(r.code,400);
 r=response();await handler({method:'POST',url:'/'},r);assert.equal(r.code,405);
 const original=globalThis.fetch;try{let calls=0;globalThis.fetch=async()=>{calls++;return {ok:false,status:403};};r=response();await handler({method:'GET',url:'/?event=4&map=4'},r);assert.equal(r.code,403);assert.equal(calls,1);assert.equal(r.data.records,undefined);}finally{globalThis.fetch=original;}
});
