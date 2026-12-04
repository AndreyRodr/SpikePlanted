import {mkdir,copyFile} from 'node:fs/promises';
await mkdir('public',{recursive:true});
for(const file of ['index.html','style.css','app.js','analytics.js','similarity.js','event-search.js','compositions.js','lab.html','lab.css','lab.js','match-model.js','match-predictor.js']) await copyFile(`src/${file}`,`public/${file}`);
await mkdir('public/data',{recursive:true});
for(const file of ['experiment.json','snapshot.json','features.csv','match-model.json']) await copyFile(`data/processed/${file}`,`public/data/${file}`);
