import {mkdir,copyFile} from 'node:fs/promises';
await mkdir('public',{recursive:true});
for(const file of ['index.html','style.css','app.js','analytics.js','similarity.js','event-search.js','compositions.js','agent-history-core.js','agent-performance.js','lab.html','lab.css','lab.js']) await copyFile(`src/${file}`,`public/${file}`);
await mkdir('public/data',{recursive:true});
for(const file of ['experiment.json','snapshot.json','features.csv','agent-performance.json']) await copyFile(`data/processed/${file}`,`public/data/${file}`);
