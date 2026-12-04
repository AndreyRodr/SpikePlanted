// Mesmas seis features e suavização de Laplace de ml/train.py.
export function teamHistory(games,team,map,day){
 const history=games.filter(g=>g.day<day&&(g.a===team||g.b===team)).sort((a,b)=>a.date.localeCompare(b.date)||a.match_id-b.match_id||a.map_index-b.map_index);
 const rows=history.map(g=>({map:g.map,won:g.a===team?g.target:1-g.target,score:g.a===team?g.score_a:g.score_b,total:g.score_a+g.score_b}));
 const own=rows.filter(g=>g.map===map),recent=rows.slice(-5),sum=(rs,key)=>rs.reduce((s,r)=>s+r[key],0);
 return {count:rows.length,mapCount:own.length,values:[(sum(rows,'won')+1)/(rows.length+2),(sum(rows,'score')+1)/(sum(rows,'total')+2),(sum(own,'won')+1)/(own.length+2),(sum(recent,'won')+1)/(recent.length+2),Math.log1p(rows.length),Math.log1p(own.length)]};
}
export function infer(model,x){
 if(model.kind==='tree'||model.kind==='forest'){
  const scores=Array(model.classes.length).fill(0),paths=[];
  for(const tree of model.trees){let node=0;const path=[];
   while(tree.left[node]!==-1){const feature=tree.feature[node],threshold=tree.threshold[node],left=Math.fround(x[feature])<=threshold;path.push({feature,threshold,value:x[feature],left});node=left?tree.left[node]:tree.right[node];}
   const sum=tree.value[node].reduce((a,b)=>a+b,0);tree.value[node].forEach((v,i)=>scores[i]+=v/sum/model.trees.length);paths.push(path);
  }
  const best=scores.indexOf(Math.max(...scores));return {target:model.classes[best],neighbors:[],votes:scores,tied:scores[0]===scores[1],path:model.kind==='tree'?paths[0]:[]};
 }

 const scaled=x.map((v,i)=>(v-model.mean[i])/model.scale[i]),p=model.params.p;
 const neighbors=model.samples.map((s,index)=>({...s,index,distance:Math.pow(s.x.reduce((sum,v,i)=>sum+Math.abs(v-scaled[i])**p,0),1/p)})).sort((a,b)=>a.distance-b.distance||a.index-b.index).slice(0,model.params.n_neighbors);
 const exact=neighbors.some(n=>n.distance===0),votes=[0,0];
 for(const n of neighbors){const weight=model.params.weights==='distance'?(exact?(n.distance===0?1:0):1/n.distance):1;votes[n.target]+=weight;}
 return {target:votes[1]>votes[0]?1:0,neighbors,votes,tied:votes[0]===votes[1]};
}
export function estimate(model,snapshot,{event,team1,team2,map,day}){
 if(Number(event)!==model.eventId||snapshot.event_id!==model.eventId||snapshot.source_sha256!==model.sourceHash)throw new Error('Modelo indisponível para este torneio ou versão do histórico.');
 const teams=new Set(snapshot.maps.flatMap(g=>[g.a,g.b]));
 if(team1===team2||!teams.has(team1)||!teams.has(team2))throw new Error('Escolha duas equipes diferentes deste torneio.');
 const end=new Date(snapshot.period[1]+'T00:00:00Z');end.setUTCDate(end.getUTCDate()+1);
 if(!/^\d{4}-\d{2}-\d{2}$/.test(day)||day<=model.trainEnd||day>end.toISOString().slice(0,10))throw new Error('Use uma data após o treino e dentro do período histórico disponível.');
 if(!snapshot.maps.some(g=>g.map===map))throw new Error('Escolha um mapa do acervo.');
 const [a,b]=[team1,team2].sort((x,y)=>x-y),ha=teamHistory(snapshot.maps,a,map,day),hb=teamHistory(snapshot.maps,b,map,day);
 if(!ha.count||!hb.count||!ha.mapCount||!hb.mapCount)throw new Error('Histórico insuficiente: ambas as equipes precisam ter jogado este mapa antes da data escolhida.');
 const x=ha.values.map((v,i)=>v-hb.values[i]);return {...infer(model,x),a,b,ha,hb,x};
}
