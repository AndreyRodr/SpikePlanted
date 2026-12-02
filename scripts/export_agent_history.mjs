// Reprocessa o cache real da coleta Python usando o mesmo contrato do servidor.
import {readFile,writeFile,readdir} from 'node:fs/promises';
import {normalizeMatch} from '../src/agent-history-core.js';
const event=process.argv[2];
if(!/^[1-9]\d*$/.test(event||''))throw new Error('Uso: node scripts/export_agent_history.mjs ID_EVENTO');
const dir=`data/raw/${event}`, results=JSON.parse(await readFile(`${dir}/results.json`,'utf8')).data;
if(String(results.id)!==event)throw new Error('Evento divergente');
const files=new Set(await readdir(dir)),records=[];let expected=0,covered=0,rejected=0;
for(const match of new Map(results.results.map(m=>[m.id,m])).values()){
 if(Number(match.isFinished)!==1||match.forfeitTeamId!=null)continue;expected++;
 const file=`match-${match.id}.json`;if(!files.has(file))continue;
 const stats=JSON.parse(await readFile(`${dir}/${file}`,'utf8')).data;
 const normalized=normalizeMatch({...match,eventId:Number(event)},stats);
 records.push(...normalized.rows);rejected+=normalized.rejected;if(normalized.rows.length)covered++;
}
await writeFile('data/agent-history.json',JSON.stringify({records,coverage:{eventId:Number(event),expected,covered,rejected,partial:covered<expected}},null,2)+'\n');
console.log(`${records.length} registros; ${covered}/${expected} séries com registros individuais.`);
