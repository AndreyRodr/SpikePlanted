// Uma observação é um jogador em um mapa efetivamente disputado.
// allMaps não entra: agregados da série duplicariam as observações.
export function normalizeMatch(match, stats, mapId = null) {
 const rows=[];let rejected=0;
 if(Number(match.isFinished)!==1 || match.forfeitTeamId!=null || !Number.isFinite(Date.parse(match.startTime)))return {rows,rejected};
 const seen=new Set();
 for(const map of stats.maps||[]){
  if(mapId!==null && Number(map.mapId)!==Number(mapId))continue;
  const reference=(match.maps||[]).filter(m=>m.title===map.title);
  if(reference.length!==1)continue;
  const scores=map.scores||[],expected=reference[0].scores||[];
  if(scores.length!==2 || expected.length!==2 || scores.some(s=>s.score==null||String(s.score).trim()===''||!Number.isFinite(Number(s.score))||Number(s.score)<0||!expected.some(e=>Number(e.teamId)===Number(s.teamId)&&Number(e.score)===Number(s.score))) || scores.filter(s=>Number(s.win)===1).length!==1)continue;
  for(const p of map.players||[]){
   const agents=p.agents||[],acs=p.averageCombatScore;
   const key=match.id+':'+map.mapId+':'+p.playerId;
   if(seen.has(key)||!Number.isInteger(Number(p.playerId))||Number(p.playerId)<=0||!Number.isInteger(Number(map.mapId))||Number(map.mapId)<=0||agents.length!==1||!Number.isInteger(Number(agents[0].id))||Number(agents[0].id)<=0||!agents[0].title||acs==null||typeof acs==='boolean'||String(acs).trim()===''||!Number.isFinite(Number(acs))||Number(acs)<0||!scores.some(s=>Number(s.teamId)===Number(p.teamId))){rejected++;continue;}
   seen.add(key);
   rows.push({matchId:Number(match.id),eventId:Number(match.eventId),date:new Date(match.startTime).toISOString(),mapId:Number(map.mapId),map:map.title,playerId:Number(p.playerId),player:p.nickname||String(p.playerId),teamId:Number(p.teamId),agentId:Number(agents[0].id),agent:agents[0].title,acs:Number(acs)});
  }
 }
 return {rows,rejected};
}
export function summarizeAgents(records, playerId, minimum=5){
 const seen=new Set(),groups=new Map();
 for(const r of records){
  const key=[r.matchId,r.mapId,r.playerId].join(':');
  if(String(r.playerId)!==String(playerId)||seen.has(key))continue;seen.add(key);
  if(!groups.has(r.agentId))groups.set(r.agentId,[]);groups.get(r.agentId).push(r);
 }
 return [...groups.entries()].map(([agentId,rs])=>{rs.sort((a,b)=>a.date.localeCompare(b.date));const values=rs.map(r=>r.acs).sort((a,b)=>a-b),n=rs.length;return {agentId,agent:rs.at(-1).agent,maps:n,mean:values.reduce((a,b)=>a+b,0)/n,median:(values[Math.floor((n-1)/2)]+values[Math.floor(n/2)])/2,recent:rs.slice(-5).reduce((a,r)=>a+r.acs,0)/Math.min(n,5),first:rs[0].date,last:rs.at(-1).date,eligible:n>=minimum};}).sort((a,b)=>b.mean-a.mean||b.maps-a.maps);
}
