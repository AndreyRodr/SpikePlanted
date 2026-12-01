import {numeric} from './analytics.js';

// KDD: selecionar perfis completos; padronizar; recuperar K vizinhos.
// É busca de similaridade, NÃO classificação supervisionada nem previsão.
export const PROFILE_FEATURES=[['averageCombatScore','ACS'],['averageDamagePerRound','ADR'],['kdRatio','K/D'],['kast','KAST'],['assistsPerRound','Assistências/round'],['firstBloodPerRound','Primeiras eliminações/round']];
export function profilePool(rows,minRounds=100){
  const counts=new Map();
  for(const row of rows)if(row.id!=null)counts.set(String(row.id),(counts.get(String(row.id))??0)+1);
  // Excluir IDs repetidos em vez de misturar agregados incompatíveis.
  return rows.filter(row=>row.id!=null&&counts.get(String(row.id))===1&&(numeric(row.roundsPlayed)??-1)>=minRounds&&PROFILE_FEATURES.every(([key])=>numeric(row[key])!==null));
}
export function nearestProfiles(rows,playerId,{minRounds=100,k=5}={}){
  const pool=profilePool(rows,minRounds),query=pool.find(r=>String(r.id)===String(playerId));
  if(!query||pool.length<2)return {neighbors:[],poolSize:pool.length,reason:'insufficient'};
  // Z-score na população consultada. Não há teste supervisionado nesta busca.
  // Para avaliar classificação, o scaler teria de ser ajustado só no treino.
  const active=PROFILE_FEATURES.map(([key,label])=>{
    const mean=pool.reduce((sum,r)=>sum+numeric(r[key]),0)/pool.length;
    const std=Math.sqrt(pool.reduce((sum,r)=>sum+(numeric(r[key])-mean)**2,0)/pool.length);
    return {key,label,std};
  }).filter(f=>f.std>1e-12);
  if(!active.length)return {neighbors:[],poolSize:pool.length,reason:'constant'};
  const neighbors=pool.filter(r=>String(r.id)!==String(playerId)).map(row=>{
    const differences=active.map(f=>({...f,delta:(numeric(row[f.key])-numeric(query[f.key]))/f.std}));
    return {row,distance:Math.sqrt(differences.reduce((sum,f)=>sum+f.delta**2,0)),closest:differences.slice().sort((a,b)=>Math.abs(a.delta)-Math.abs(b.delta)).slice(0,2).map(f=>f.label)};
  }).sort((a,b)=>a.distance-b.distance||String(a.row.id).localeCompare(String(b.row.id))).slice(0,Math.max(1,Math.min(10,Math.floor(Number(k)||5))));
  return {neighbors,poolSize:pool.length,dimensions:active.length,reason:null};
}
