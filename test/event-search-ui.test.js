import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

test('buscas substituem opções, limpam seleção removida e preservam lista em erro',async()=>{
 const elements=Object.fromEntries(['event-query','search-event','search-status','event','load'].map(id=>[id,{value:'',disabled:false,addEventListener(_,fn){this.click=fn;}}]));
 const select=elements.event;
 select.options=[{value:'3218',textContent:'Champions 2024'},{value:'',textContent:'Todos'},{value:'custom',textContent:'Outro ID'}];select.value='3218';
 select.replaceChildren=function(...options){this.options=options;};let changes=0;
 select.dispatchEvent=()=>changes++;
 let events=[{id:11,title:'EMEA'}],ok=true;
 runInNewContext(readFileSync(new URL('../src/event-search.js',import.meta.url),'utf8'),{
 document:{getElementById:id=>elements[id]},Option:function(title,value){this.textContent=title;this.value=value;},Event:function(){},
 fetch:async()=>({ok,json:async()=>({events,error:'Erro simulado'})})
 });
 elements['event-query'].value='EMEA';await elements['search-event'].click();select.value='11';
 events=[{id:22,title:'Americas'},{id:22,title:'Americas'}];elements['event-query'].value='Americas';await elements['search-event'].click();
 assert.deepEqual(Array.from(select.options,o=>o.value),['3218','','22','custom']);assert.equal(select.value,'');assert.equal(changes,1);
 ok=false;await elements['search-event'].click();assert.ok(select.options.some(o=>o.value==='22'));
 ok=true;events=[];await elements['search-event'].click();assert.equal(select.options.length,3);
});
