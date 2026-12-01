// KDD: seleção por evento/mapa, validação contra resultados e agrupamento
// pelo conjunto ordenado de cinco agentes. Análise descritiva, não previsão.
export function aggregate(results,payloads,mapName,mapId){
 const expected=new Map();
 for(const match of results){
  if(Number(match.isFinished)!==1||match.forfeitTeamId!=null)continue;
  const maps=(match.maps||[]).filter(m=>m.title===mapName);
  if(maps.length!==1)continue;
  const scores=maps[0].scores||[];
  if(scores.length!==2||scores.filter(s=>Number(s.win)===1).length!==1)continue;
  for(const score of scores)expected.set(match.id+':'+score.teamId,{match,score});
 }
 const seen=new Set(),groups=new Map();
 for(const {teamId,data} of payloads){
  const catalog=new Map();
  for(const comp of data.agentsCompositions||[]){
   const agents=comp.agents||[];
   if(agents.length!==5||agents.some(a=>!Number.isInteger(a.id)||!a.title)||new Set(agents.map(a=>a.id)).size!==5)continue;
   catalog.set(agents.map(a=>a.id).sort((a,b)=>a-b).join(','),agents.map(a=>({id:a.id,title:a.title,role:a.role})));
  }
  for(const record of data.matches||[]){
   const key=record.matchId+':'+teamId,reference=expected.get(key);
   const ids=String(record.agentComposition||'').split(',').map(Number).sort((a,b)=>a-b),signature=ids.join(','),agents=catalog.get(signature);
   const score=record.map?.scores?.find(s=>Number(s.teamId)===teamId);
   if(!reference||seen.has(key)||Number(record.map?.mapId)!==mapId||record.map?.mapTitle!==mapName||!agents||!score||Number(score.win)!==Number(reference.score.win)||Number(score.score)!==Number(reference.score.score))continue;
   seen.add(key);
   if(!groups.has(signature))groups.set(signature,{agents,played:0,won:0,teams:new Set()});
   const group=groups.get(signature);group.played++;group.won+=Number(score.win);group.teams.add(teamId);
  }
 }
 return {rows:[...groups.values()].map(g=>({...g,teams:g.teams.size,winRate:100*g.won/g.played})).sort((a,b)=>b.winRate-a.winRate||b.played-a.played),covered:seen.size,expected:expected.size};
}
const maps={1:'Split',2:'Bind',3:'Haven',4:'Ascent',5:'Icebox',6:'Breeze',7:'Fracture',8:'Pearl',9:'Lotus',10:'Sunset',11:'Abyss',12:'Corrode',13:'Summit'};
export default async function handler(req,res){
 if(req.method!=='GET')return res.status(405).json({error:'Método não permitido.'});
 const q=new URL(req.url,'https://spikeplanted.local').searchParams,event=q.get('event'),map=q.get('map');
 if(!/^[1-9]\d{0,7}$/.test(event||'')||!maps[map])return res.status(400).json({error:'Selecione um torneio específico e um mapa.'});
 const deadline=Date.now()+48000;
 async function get(path){const response=await fetch('https://api.thespike.gg/'+path,{headers:{Accept:'application/json'},signal:AbortSignal.timeout(Math.max(1,Math.min(12000,deadline-Date.now())))});if(!response.ok){const error=new Error('TheSpike respondeu HTTP '+response.status);error.status=response.status;throw error;}return response.json();}
 try{
  const eventData=await get('events/'+event+'/results?language=en');
  if(String(eventData.id)!==event||!Array.isArray(eventData.results))throw new Error('Resultados do evento indisponíveis.');
  const results=eventData.results;
  const teamIds=[...new Set(results.filter(m=>Number(m.isFinished)===1&&m.forfeitTeamId==null&&(m.maps||[]).some(x=>x.title===maps[map])).flatMap(m=>(m.teams||[]).map(t=>t.id)))].filter(Number.isInteger);
  if(teamIds.length>32)return res.status(422).json({error:'Este evento excede o limite de 32 equipes por consulta. Selecione uma fase mais específica.'});
  const payloads=[];let failures=0;
  // Coleta sequencial limitada, sem repetir bloqueios. Cache evita recoletas frequentes.
  for(const teamId of teamIds){
   if(Date.now()>deadline-1000){failures+=teamIds.length-payloads.length-failures;break;}
   try{const data=await get('teams/'+teamId+'/stats/data?event='+event+'&map='+map);if(!Array.isArray(data.matches)||!Array.isArray(data.agentsCompositions))throw new Error('Formato inválido');payloads.push({teamId,data});}
   catch(error){if(error.status===403||error.status===429)throw error;failures++;}
   if(teamId!==teamIds.at(-1))await new Promise(resolve=>setTimeout(resolve,1000));
  }
  const summary=aggregate(results,payloads,maps[map],Number(map));
  res.setHeader('Cache-Control','public, s-maxage=900');
  return res.status(200).json({...summary,event:eventData.title,map:maps[map],teamsChecked:payloads.length,teamsTotal:teamIds.length,failures,collectedAt:new Date().toISOString()});
 }catch(error){return res.status(502).json({error:error.message||'Não foi possível consultar as composições.'});}
}
