import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
function setup(){
 const node=()=>({value:'',hidden:true,children:[],handlers:{},attrs:{},addEventListener(k,fn){this.handlers[k]=fn;},setAttribute(k,v){this.attrs[k]=v;},removeAttribute(k){delete this.attrs[k];},replaceChildren(...c){this.children=c;this.options=c;},setCustomValidity(v){this.validity=v;},scrollIntoView(){},select(){},add(o){this.options.push(o);},dispatchEvent(){this.changed=true;}});
 const elements=Object.fromEntries(['event-query','event-options','event','search-status'].map(k=>[k,node()]));
 elements.event.options=[{value:'3218',textContent:'Champions 2024'},{value:'',textContent:'Todos os torneios'},{value:'custom',textContent:'Outro ID'}];elements.event.value='3218';elements['event-query'].value='Champions 2024';
 let scheduled,requests=[];
 runInNewContext(readFileSync(new URL('../src/event-search.js',import.meta.url),'utf8'),{document:{getElementById:k=>elements[k],createElement:node},Option:function(t,v){this.textContent=t;this.value=v;},Event:function(){},AbortController,setTimeout:fn=>{scheduled=fn;},clearTimeout:()=>{scheduled=null;},fetch:()=>new Promise(resolve=>requests.push(resolve))});
 return {elements,requests,run:()=>scheduled(),type(text){elements['event-query'].value=text;elements['event-query'].handlers.input();},reply(i,events){requests[i]({ok:true,json:async()=>({events})});}};
}
test('autocomplete aguarda digitação e substitui sugestões; seleção por teclado atualiza evento',async()=>{
 const s=setup();s.type('EMEA');assert.equal(s.requests.length,0);const first=s.run();s.reply(0,[{id:11,title:'EMEA'}]);await first;
 s.type('Americas');assert.equal(s.elements['event-options'].children.length,0);const second=s.run();s.reply(1,[{id:22,title:'Americas'},{id:22,title:'Americas'}]);await second;
 assert.equal(s.elements['event-options'].children.length,1);
 const input=s.elements['event-query'];input.handlers.keydown({key:'ArrowDown',preventDefault(){}});input.handlers.keydown({key:'Enter',preventDefault(){}});
 assert.equal(s.elements.event.value,'22');assert.equal(input.value,'Americas');assert.equal(s.elements['event-options'].hidden,true);assert.equal(s.elements.event.changed,true);
});
test('respostas atrasadas não sobrescrevem nova busca e blur restaura seleção',async()=>{
 const s=setup();s.type('EMEA');const old=s.run();s.type('Americas');const latest=s.run();s.reply(1,[{id:22,title:'Americas'}]);await latest;s.reply(0,[{id:11,title:'EMEA'}]);await old;
 assert.equal(s.elements['event-options'].children[0].textContent,'Americas');
 s.elements['event-query'].handlers.blur();assert.equal(s.elements['event-query'].value,'Champions 2024');assert.equal(s.elements['event-options'].hidden,true);
});
test('menos de três caracteres não consulta API; clique seleciona opção fixa',()=>{
 const s=setup();s.type('To');assert.equal(s.requests.length,0);s.elements['event-options'].children[0].handlers.click();assert.equal(s.elements.event.value,'');
});
