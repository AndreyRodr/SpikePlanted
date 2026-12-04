import {estimate} from './match-model.js';
const $=id=>document.getElementById(id);
let model,snapshot;
const names=new Map();
function clear(){ $('prediction-output').replaceChildren(); }
function sync(){clear();$('predict-match').disabled=!model||String(model.eventId)!==$('analysis-event').value;}
$('analysis-event').addEventListener('change',sync);
for(const id of ['predict-a','predict-b','predict-map','predict-day'])$(id).addEventListener('change',clear);
function paragraph(text){const p=document.createElement('p');p.textContent=text;$('prediction-output').append(p);}
$('prediction-form').addEventListener('submit',event=>{
 event.preventDefault();clear();
 try{
  const day=$('predict-day').value,map=$('predict-map').value;
  const r=estimate(model,snapshot,{event:$('analysis-event').value,team1:Number($('predict-a').value),team2:Number($('predict-b').value),map,day});
  const winner=r.target?r.a:r.b;
  paragraph(`Estimativa do modelo: ${names.get(winner)} vence em ${map}. Simulação usando somente resultados anteriores a ${day} (UTC).`);
  paragraph(`${model.name}${model.params?.n_neighbors?' com K='+model.params.n_neighbors:''}. Acertos no teste: ${(100*model.testAccuracy).toFixed(1)}% em ${model.testCount} mapas. Não é uma probabilidade de vitória.`);
  if(r.tied)paragraph('Houve empate na votação; o algoritmo desempata pela classe B. Não há preferência clara na combinação do modelo.');
  paragraph(`A = ${names.get(r.a)} (${r.ha.count} mapas anteriores; ${r.ha.mapCount} neste mapa). B = ${names.get(r.b)} (${r.hb.count} mapas anteriores; ${r.hb.mapCount} neste mapa). A/B seguem a ordem dos IDs, não a ordem dos seletores.`);
  const table=document.createElement('table'),head=document.createElement('tr');
  for(const text of ['Fator histórico','Equipe A','Equipe B','Diferença A − B']){const th=document.createElement('th');th.textContent=text;head.append(th);}table.append(head);
  const labels=['Taxa de vitórias','Proporção de rounds vencidos','Vitórias neste mapa','Vitórias nos últimos 5 mapas','Experiência total (log)','Experiência no mapa (log)'];
  labels.forEach((label,i)=>{const tr=document.createElement('tr');for(const value of [label,...[r.ha.values[i],r.hb.values[i],r.x[i]].map((v,j)=>i<4?(100*v).toFixed(1)+(j===2?' p.p.':'%'):v.toFixed(3))]){const td=document.createElement('td');td.textContent=value;tr.append(td);}table.append(tr);});
  const wrap=document.createElement('div');wrap.className='table-scroll';wrap.append(table);$('prediction-output').append(wrap);
  paragraph('Taxas usam suavização de Laplace, como no treinamento. Os fatores acima são entradas do modelo, não efeitos causais nem uma explicação por importância individual.');
  if(model.kind==='tree')for(const step of r.path)paragraph(`Regra aplicada: ${labels[step.feature]} (A − B) = ${step.value.toFixed(3)} ${step.left?'≤':'>'} ${step.threshold.toFixed(3)}.`);
  if(model.kind==='forest'){
   paragraph(`A estimativa combina ${model.trees.length} árvores. As importâncias abaixo descrevem o modelo inteiro, não causas desta previsão.`);
   model.importances.map((v,i)=>({v,i})).sort((a,b)=>b.v-a.v).slice(0,3).forEach(f=>paragraph(`${labels[f.i]}: ${(100*f.v).toFixed(1)}% da importância total no modelo.`));
  }
  for(const n of r.neighbors)paragraph(`Referência de treino: ${n.teamA} × ${n.teamB}, ${n.map}, ${n.date}. Vencedor observado: ${n.target?n.teamA:n.teamB}. Distância padronizada: ${n.distance.toFixed(3)}. A referência pode ser de outro mapa; o modelo compara as seis características históricas.`);
 }catch(error){paragraph(error.message);}
});
export function setPredictor(nextModel,nextSnapshot){
 model=nextModel;snapshot=nextSnapshot;names.clear();clear();
 if(!model||!snapshot){$('predict-match').disabled=true;for(const id of ['predict-a','predict-b','predict-map'])$(id).replaceChildren();$('prediction-note').textContent='Selecione um torneio e aguarde o treinamento.';return;}
 for(const g of snapshot.maps){names.set(g.a,g.team_a);names.set(g.b,g.team_b);}
 const teams=[...names].sort((a,b)=>a[1].localeCompare(b[1]));
 for(const id of ['predict-a','predict-b'])$(id).replaceChildren(...teams.map(([value,label])=>new Option(label,String(value))));
 $('predict-b').selectedIndex=1;
 $('predict-map').replaceChildren(...[...new Set(snapshot.maps.map(g=>g.map))].sort().map(m=>new Option(m,m)));
 const first=new Date(model.trainEnd+'T00:00:00Z');first.setUTCDate(first.getUTCDate()+1);
 const last=new Date(snapshot.period[1]+'T00:00:00Z');last.setUTCDate(last.getUTCDate()+1);
 $('predict-day').min=first.toISOString().slice(0,10);$('predict-day').max=last.toISOString().slice(0,10);$('predict-day').value=$('predict-day').max;
 $('prediction-note').textContent=`Modelo do ${snapshot.event}. Treinado até ${model.trainEnd}; simulações de ${$('predict-day').min} a ${$('predict-day').max}. O último dia simula um confronto após o acervo. Os filtros de data/mapa do acervo abaixo não alteram este formulário.`;
 sync();
}
