// Combobox remoto: debounce, cancelamento e versão impedem sugestões obsoletas.
const $=id=>document.getElementById(id);
const input=$('event-query'),list=$('event-options'),select=$('event'),message=$('search-status');
const defaults=[...select.options].map(o=>({id:o.value,title:o.textContent}));
let selected=defaults.find(e=>e.id===select.value),items=[],active=-1,timer,controller,version=0;
function cancel(){clearTimeout(timer);controller?.abort();version++;}
function close(){list.hidden=true;input.setAttribute('aria-expanded','false');input.removeAttribute('aria-activedescendant');active=-1;}
function highlight(index){
 active=index;
 [...list.children].forEach((node,i)=>node.setAttribute('aria-selected',String(i===active)));
 if(active>=0){input.setAttribute('aria-activedescendant','event-option-'+active);list.children[active].scrollIntoView({block:'nearest'});}
}
function choose(item){
 cancel();selected=item;input.value=item.title;input.setCustomValidity('');
 select.replaceChildren(...defaults.map(e=>new Option(e.title,e.id)));
 if(!defaults.some(e=>e.id===item.id))select.add(new Option(item.title,item.id));
 select.value=item.id;select.dispatchEvent(new Event('change',{bubbles:true}));
 message.textContent='Selecionado: '+item.title;close();
}
function show(results){
 items=results;active=-1;input.removeAttribute('aria-activedescendant');
 list.replaceChildren(...items.map((item,i)=>{
  const node=document.createElement('div');node.id='event-option-'+i;node.setAttribute('role','option');node.setAttribute('aria-selected','false');node.textContent=item.title;
  node.addEventListener('mousedown',e=>e.preventDefault());
  node.addEventListener('click',()=>choose(item));return node;
 }));
 list.hidden=!items.length;input.setAttribute('aria-expanded',String(!!items.length));
}
async function search(query,ticket){
 controller=new AbortController();
 try{
  const response=await fetch('/api/events?q='+encodeURIComponent(query),{signal:controller.signal});
  const data=await response.json();
  if(ticket!==version)return;
  if(!response.ok||!Array.isArray(data.events))throw new Error(data.error||'Falha na busca.');
  const seen=new Set();
  const found=data.events.filter(e=>e.id!=null&&e.title).map(e=>({id:String(e.id),title:e.title})).filter(e=>{if(seen.has(e.id))return false;seen.add(e.id);return true;});
  show(found);message.textContent=found.length?found.length+' torneios encontrados. Selecione uma opção.':'Nenhum torneio encontrado. Tente outro nome.';
 }catch(error){if(ticket!==version||error.name==='AbortError')return;show([]);message.textContent='Não foi possível pesquisar. Tente novamente.';}
}
input.addEventListener('input',()=>{
 cancel();show([]);const query=input.value.trim();
 input.setCustomValidity(input.value===selected.title?'':'Selecione um torneio nas sugestões.');
 if(query.length<3){show(defaults.filter(e=>e.title.toLowerCase().includes(query.toLowerCase())));message.textContent='Digite pelo menos 3 caracteres para pesquisar.';return;}
 message.textContent='Buscando torneios…';const ticket=version;
 timer=setTimeout(()=>search(query,ticket),350);
});
input.addEventListener('focus',()=>{if(input.value===selected.title){show(defaults);input.select();}});
input.addEventListener('blur',()=>{cancel();close();input.value=selected.title;input.setCustomValidity('');message.textContent='Selecionado: '+selected.title;});
input.addEventListener('keydown',e=>{
 if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();if(list.hidden)show(items.length?items:defaults);if(items.length)highlight((active+(e.key==='ArrowDown'?1:active<0?0:-1)+items.length)%items.length);}
 if(e.key==='Enter'&&!list.hidden){e.preventDefault();if(active>=0)choose(items[active]);}
 if(e.key==='Escape'){e.preventDefault();cancel();close();input.value=selected.title;input.setCustomValidity('');}
});
