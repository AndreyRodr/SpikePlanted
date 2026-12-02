import {normalizeMatch} from '../src/agent-history-core.js';
// Consulta limitada por evento/mapa; o navegador reutiliza os registros ao trocar jogador.
export default async function handler(req,res){
 if(req.method!=='GET')return res.status(405).json({error:'Método não permitido.'});
 const q=new URL(req.url,'https://spikeplanted.local').searchParams,event=q.get('event'),map=q.get('map');
 if(!/^[1-9]\d{0,7}$/.test(event||'')||!/^([1-9]|1[0-3])$/.test(map||''))return res.status(400).json({error:'Selecione um torneio específico e um mapa.'});
 const deadline=Date.now()+48000,records=[],failures=[];let checked=0,rejected=0,lastRequest=0;
 async function get(path){await new Promise(resolve=>setTimeout(resolve,Math.max(0,1000-(Date.now()-lastRequest))));lastRequest=Date.now();const response=await fetch('https://api.thespike.gg/'+path,{headers:{Accept:'application/json'},signal:AbortSignal.timeout(Math.max(1,Math.min(10000,deadline-Date.now())))});if(!response.ok){const error=new Error('TheSpike respondeu HTTP '+response.status);error.status=response.status;throw error;}return response.json();}
 try{
  const results=await get('events/'+event+'/results?language=en');
  if(String(results.id)!==event||!Array.isArray(results.results))throw new Error('Resultados incompatíveis com o torneio.');
  // Os nomes vêm do catálogo da própria fonte, sem inferir pelo país-sede.
  const overview=await get('events/'+event+'/stats/overview?language=en');
  const mapName=(overview.mapCounts||[]).find(m=>Number(m.id)===Number(map))?.title;
  if(!mapName)return res.status(422).json({error:'Mapa não encontrado no resumo deste torneio.'});
  const unique=new Map(results.results.filter(m=>Number(m.isFinished)===1&&m.forfeitTeamId==null&&(m.maps||[]).some(x=>x.title===mapName)).map(m=>[m.id,m]));
  const matches=[...unique.values()].sort((a,b)=>Date.parse(b.startTime)-Date.parse(a.startTime));
  for(const match of matches.slice(0,24)){
   if(Date.now()>deadline-2000)break;
   try{const data=await get('match/'+match.id+'/stats?language=en');if(!Array.isArray(data.maps))throw new Error('Estatísticas ausentes');const normalized=normalizeMatch({...match,eventId:Number(event)},data,Number(map));records.push(...normalized.rows);rejected+=normalized.rejected;if(!normalized.rows.length)failures.push(match.id);}
   catch(error){if([401,403,429].includes(error.status))throw error;failures.push(match.id);}
   checked++;
  }
  const covered=new Set(records.map(r=>r.matchId)).size;
  res.setHeader('Cache-Control','public, s-maxage=900');
  return res.status(200).json({eventId:Number(event),event:results.title,mapId:Number(map),map:mapName,records,coverage:{expected:matches.length,checked,covered,failures:failures.length,rejected,expectedPlayerMaps:matches.length*10,coveredPlayerMaps:records.length,partial:covered<matches.length||records.length<matches.length*10},collectedAt:new Date().toISOString(),source:'THESPIKE.GG /match/{id}/stats'});
 }catch(error){return res.status([401,403,429].includes(error.status)?error.status:502).json({error:error.message||'Coleta indisponível. Nenhum valor foi estimado.'});}
}
