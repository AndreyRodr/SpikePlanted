import {summarizeAgents} from './agent-history-core.js';
const $=id=>document.getElementById(id);
let data=null,models=null,version=0,controller;
const format=n=>Number.isFinite(n)?n.toLocaleString('pt-BR',{maximumFractionDigits:1}):'—';
function clear(){
 version++;controller?.abort();data=null;models=null;
 $('agent-player').replaceChildren(new Option('Carregue o histórico primeiro',''));
 $('agent-player').disabled=true;$('agent-history-rows').replaceChildren();
 $('agent-load').disabled=false;$('agent-export').disabled=true;
 $('agent-history-status').textContent='Escolha um torneio e um mapa e carregue o histórico individual.';
 $('agent-model-status').textContent='Previsões dependem de histórico suficiente e avaliação em partidas posteriores.';
}
for(const id of ['event','custom-event','map'])$(id).addEventListener('change',clear);
function render(){
 $('agent-history-rows').replaceChildren();if(!data)return;
 const player=$('agent-player').value,rows=summarizeAgents(data.records,player,5),c=data.coverage;
 $('agent-history-status').textContent=`${data.event} · ${data.map} · ${c.covered}/${c.expected} séries com registros individuais; ${c.checked} consultadas; ${c.coveredPlayerMaps}/${c.expectedPlayerMaps} registros jogador-mapa. ${c.partial?'Cobertura parcial: esta comparação não representa todo o torneio. ':''}${rows.reduce((n,r)=>n+r.maps,0)} mapas disponíveis deste jogador. Coleta: ${new Date(data.collectedAt).toLocaleString('pt-BR')}.`;
 const group=models?.groups?.find(g=>g.eventId===data.eventId&&g.mapId===data.mapId&&String(g.playerId)===player);
 const last=data.records.filter(r=>String(r.playerId)===player).map(r=>Date.parse(r.date)).sort((a,b)=>b-a)[0];
 const stale=group&&last>Date.parse(group.last),evaluation=group?.evaluation;
 const valid=group&&!stale&&evaluation.status==='validated';
 if(!group)$('agent-model-status').textContent='Estimativa indisponível: este recorte ainda não tem um modelo avaliado. A tabela mostra somente desempenho observado.';
 else if(stale)$('agent-model-status').textContent='Há registros mais recentes que o treinamento. A estimativa fica indisponível até uma nova avaliação.';
 else if(!valid)$('agent-model-status').textContent=evaluation.reason+(evaluation.mae!=null?` MAE do modelo: ${format(evaluation.mae)} ACS; média histórica: ${format(evaluation.baselineMAE)} ACS.`:'');
 else $('agent-model-status').textContent=`${evaluation.model} · erro médio absoluto no teste: ${format(evaluation.mae)} ACS; referência da média histórica: ${format(evaluation.baselineMAE)} ACS. ${evaluation.testRows} observações de teste, de ${evaluation.testStart} a ${evaluation.testEnd}. Estimativa após o histórico até ${group.last.slice(0,10)}; não é garantia de melhora.`;
 const enriched=rows.map(r=>({...r,prediction:valid&&r.eligible?group.agents.find(a=>a.agentId===r.agentId)?.expectedACS:null}));
 if(valid)enriched.sort((a,b)=>(b.prediction??-Infinity)-(a.prediction??-Infinity));
 for(const row of enriched){
  const tr=document.createElement('tr');
  for(const value of [row.agent,row.maps,format(row.mean),format(row.median),format(row.recent),row.eligible?format(row.prediction):'Amostra < 5',row.last.slice(0,10)]){const td=document.createElement('td');td.textContent=value;tr.append(td);}
  $('agent-history-rows').append(tr);
 }
 if(!rows.length)$('agent-model-status').textContent='Nenhum registro individual válido deste jogador. Ausência de dados não equivale a ACS zero.';
}
$('agent-player').addEventListener('change',render);
$('agent-load').addEventListener('click',async()=>{
 clear();const event=$('event').value==='custom'?$('custom-event').value:$('event').value,map=$('map').value;
 if(!/^[1-9]\d*$/.test(event)||!map){$('agent-history-status').textContent='Selecione um torneio específico e um mapa nos filtros acima.';return;}
 const ticket=version;controller=new AbortController();$('agent-load').disabled=true;$('agent-history-status').textContent='Conferindo resultados e estatísticas individuais. A coleta pode levar até um minuto…';
 try{
  const response=await fetch('/api/player-agents?'+new URLSearchParams({event,map}),{signal:controller.signal});const result=await response.json();
  if(ticket!==version)return;if(!response.ok)throw new Error(result.error||'Histórico indisponível.');
  let modelResult=null;
  try{const response=await fetch('/data/agent-performance.json',{signal:controller.signal});if(response.ok)modelResult=await response.json();}catch(error){if(error.name==='AbortError')throw error;}
  if(ticket!==version)return;
  data=result;models=modelResult;
  const players=[...new Map(data.records.map(r=>[r.playerId,r.player])).entries()].sort((a,b)=>a[1].localeCompare(b[1]));
  $('agent-player').replaceChildren(...players.map(([id,name])=>new Option(name,String(id))));
  $('agent-player').disabled=!players.length;$('agent-export').disabled=!data.records.length;render();
 }catch(error){if(ticket===version&&error.name!=='AbortError')$('agent-history-status').textContent=error.message+' Nenhuma previsão foi gerada.';}
 finally{if(ticket===version)$('agent-load').disabled=false;}
});
$('agent-export').addEventListener('click',()=>{
 if(!data)return;
 const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'})),a=document.createElement('a');a.href=url;a.download=`spikeplanted-historico-${data.eventId}-${data.mapId}.json`;a.click();URL.revokeObjectURL(url);
});
