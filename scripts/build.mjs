import {mkdir,copyFile} from 'node:fs/promises';
await mkdir('public',{recursive:true});
for(const file of ['index.html','style.css','app.js','analytics.js']) await copyFile(`src/${file}`,`public/${file}`);
