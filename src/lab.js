// Análise contextual: nunca reutilizar um modelo para evento diferente.
const $=id=>document.getElementById(id),pct=x=>(100*x).toFixed(1)+'%';
const params=new URLSearchParams(location.search);
let report,snapshot;
const labels={experience_diff:'Experiência em mapas',round_share_diff:'Rounds vencidos no histórico',win_rate_diff:'Vitórias no histórico',map_experience_diff:'Experiência no mapa',map_win_rate_diff:'Vitórias no mapa',recent_form_diff:'Forma nos últimos cinco mapas'};
function bars(id,entries){const root=$(id);root.replaceChildren();const max=Math.max(1,...entries.map(e=>e[1]));for(const [label,value]of entries){const row=document.createElement('div');row.className='chart-row';const name=document.createElement('span');name.textContent=label;const track=document.createElement('div');track.className='chart-track';const fill=document.createElement('div');fill.className='chart-fill';fill.style.width=Math.max(0,value/max*100)+'%';track.append(fill);const amount=document.createElement('span');amount.textContent=Number.isInteger(value)?value:value.toFixed(3);row.append(name,track,amount);root.append(row);}if(!entries.length)root.textContent='Sem registros neste recorte.';}
function render(){
 const event=$('analysis-event').value,map=$('analysis-map').value,region=$('analysis-region').value;
 const query=new URLSearchParams({event,map,region});history.replaceState(null,'','/lab.html?'+query);
 $('analysis-content').hidden=true;
 if(!report||!snapshot)return;
 if(event!==String(report.event_id)||region){
  $('analysis-status').textContent='Ainda não há base histórica e modelo validados para este recorte. Consulte os rankings no dashboard. Nenhum resultado de outro torneio foi aplicado.';
  return;
 }
 $('analysis-content').hidden=false;
 $('analysis-status').textContent=snapshot.event+' · acervo de '+snapshot.period.join(' a ')+'.';
 const from=$('date-from').value,to=$('date-to').value,mapName=$('analysis-map').selectedOptions[0].textContent;
 if(from&&to&&from>to){$('archive-count').textContent='A data inicial deve ser anterior à final.';for(const id of ['map-chart','timeline','agent-chart'])$(id).replaceChildren();return;}
 const games=snapshot.maps.filter(g=>(!from||g.day>=from)&&(!to||g.day<=to)&&(!map||g.map===mapName));
 $('archive-count').textContent=games.length+' mapas em '+new Set(games.map(g=>g.match_id)).size+' séries neste período.';
 const maps=new Map(),days=new Map();for(const g of games){maps.set(g.map,(maps.get(g.map)||0)+1);days.set(g.day,(days.get(g.day)||0)+1);}
 bars('map-chart',[...maps].sort((a,b)=>b[1]-a[1]));bars('timeline',[...days].sort((a,b)=>a[0].localeCompare(b[0])));
 bars('agent-chart',snapshot.agentCounts.map(a=>[a.title,map?Number(a.maps.find(m=>String(m.mapId)===map)?.pickCount??0):Number(a.count)]).filter(e=>e[1]>0).sort((a,b)=>b[1]-a[1]).slice(0,15));
}
for(const [id,key]of [['analysis-event','event'],['analysis-map','map'],['analysis-region','region']]){
 const value=params.has(key)?params.get(key):(key==='event'?'3218':'');
 if(![...$(id).options].some(o=>o.value===value))$(id).add(new Option((key==='event'?'Evento ':'ID ')+value,value));
 $(id).value=value;$(id).addEventListener('change',render);
}
try{
 const responses=await Promise.all([fetch('/data/experiment.json'),fetch('/data/snapshot.json')]);if(responses.some(r=>!r.ok))throw new Error('Histórico temporariamente indisponível.');
 [report,snapshot]=await Promise.all(responses.map(r=>r.json()));
 $('date-from').value=snapshot.period[0];$('date-to').value=snapshot.period[1];
 for(const id of ['date-from','date-to'])$(id).addEventListener('change',render);
 $('coverage-note').textContent='Cobertura: '+snapshot.audit.maps_in_results+' mapas validados nos resultados. O resumo da fonte informa '+snapshot.audit.maps_in_overview+'; as contagens de agentes vêm desse agregado e podem ter cobertura diferente.';
 bars('signals',Object.entries(report.models.find(m=>m.name==='Random Forest').importances).sort((a,b)=>b[1]-a[1]).map(([key,value])=>[labels[key],value]));
 let rules=report.models.find(m=>m.rules).rules;
 for(const [key,label]of Object.entries(labels))rules=rules.replaceAll(key,label+' (A − B)');
 $('patterns').textContent=rules.replaceAll('class: 1','estimativa: A vence').replaceAll('class: 0','estimativa: B vence');
 const chosen=report.models.find(m=>m.selected);
 $('reliability').textContent='Poder preditivo limitado: '+chosen.name+' foi selecionado na validação e acertou '+pct(chosen.test.accuracy)+' de '+report.test_rows+' mapas de teste. Use como análise exploratória, não como previsão confiável.';
 $('model-scope').textContent='Modelos do '+report.event+'. Treino: '+report.train_rows+' mapas ('+report.train_period.join(' a ')+'). Teste: '+report.test_rows+' mapas ('+report.test_period.join(' a ')+'). Escopo dos modelos: todos os mapas do evento, independentemente do filtro visual.';
 for(const model of report.models){const tr=document.createElement('tr');for(const value of [model.name,pct(model.test.accuracy),pct(model.test.f1_macro)]){const td=document.createElement('td');td.textContent=value;tr.append(td);}$('model-summary').append(tr);}
 render();
}catch(error){$('analysis-content').hidden=true;$('analysis-status').textContent=error.message;}
