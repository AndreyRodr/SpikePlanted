import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {summarizeAgents} from '../src/agent-history-core.js';
function setup(){
 const node=()=>({value:'',disabled:false,textContent:'',children:[],handlers:{},addEventListener(k,fn){this.handlers[k]=fn;},replaceChildren(...items){this.children=items;if(items[0]?.value)this.value=items[0].value;},append(...items){this.children.push(...items);}});
 const ids=['event','custom-event','map','agent-player','agent-history-rows','agent-load','agent-export','agent-history-status','agent-model-status'];
 const elements=Object.fromEntries(ids.map(id=>[id,node()]));elements.event.value='3218';elements.map.value='4';
 const requests=[];
 const code=readFileSync(new URL('../src/agent-performance.js',import.meta.url),'utf8').replace(/^import .*\n/,'');
 runInNewContext(code,{summarizeAgents,document:{getElementById:id=>elements[id],createElement:node},Option:function(text,value){this.textContent=text;this.value=value;},AbortController,URLSearchParams,fetch:()=>new Promise(resolve=>requests.push(resolve))});
 return {elements,requests,click:()=>elements['agent-load'].handlers.click(),reply(i,data,ok=true){requests[i]({ok,json:async()=>data});}};
}
const payload={eventId:3218,event:'Champions',mapId:4,map:'Ascent',collectedAt:'2024-01-02T00:00:00Z',coverage:{covered:1,expected:2,checked:1,partial:true,coveredPlayerMaps:1,expectedPlayerMaps:20},records:[{matchId:1,mapId:4,playerId:7,player:'P',agentId:8,agent:'Omen',acs:200,date:'2024-01-01T00:00:00Z'}]};
const tick=()=>new Promise(resolve=>setImmediate(resolve));
test('histórico parcial aparece sem inventar previsão e filtro limpa resultados',async()=>{
 const s=setup(),pending=s.click();s.reply(0,payload);await tick();s.reply(1,{groups:[]});await pending;
 assert.equal(s.elements['agent-history-rows'].children.length,1);
 assert.match(s.elements['agent-model-status'].textContent,/indisponível/);
 assert.match(s.elements['agent-history-status'].textContent,/parcial/);
 s.elements.map.handlers.change();assert.equal(s.elements['agent-history-rows'].children.length,0);assert.equal(s.elements['agent-export'].disabled,true);
});
test('resposta antiga após mudança de mapa não reaparece',async()=>{
 const s=setup(),pending=s.click();s.elements.map.value='5';s.elements.map.handlers.change();s.reply(0,payload);await pending;
 assert.equal(s.elements['agent-history-rows'].children.length,0);assert.equal(s.requests.length,1);
});
