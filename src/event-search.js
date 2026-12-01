const input=document.getElementById('event-query'),button=document.getElementById('search-event'),message=document.getElementById('search-status'),select=document.getElementById('event');
// Somente as opções iniciais são permanentes; resultados não se acumulam.
const defaults=[...select.options].map(o=>({id:o.value,title:o.textContent}));
button.addEventListener('click',async()=>{
  const query=input.value.trim();
  if(query.length<3){message.textContent='Digite ao menos 3 caracteres.';return;}
  if(document.getElementById('load').disabled)return;
  button.disabled=true;message.textContent='Buscando torneios…';
  try{
    const response=await fetch('/api/events?q='+encodeURIComponent(query));const data=await response.json();
    if(!response.ok)throw new Error(data.error||'Falha na busca.');
    if(!Array.isArray(data.events))throw new Error('Resposta de busca inválida.');
    if(document.getElementById('load').disabled){message.textContent='Aguarde a consulta atual e repita a busca.';return;}
    const previous=select.value,seen=new Set(defaults.map(e=>e.id));
    const found=data.events.filter(e=>{const id=String(e.id);if(seen.has(id))return false;seen.add(id);return true;});
    select.replaceChildren(...defaults.filter(e=>e.id!=='custom').map(e=>new Option(e.title,e.id)),...found.map(e=>new Option(e.title,String(e.id))),new Option('Outro ID de evento','custom'));
    select.value=seen.has(previous)?previous:'';
    if(select.value!==previous)select.dispatchEvent(new Event('change',{bubbles:true}));
    message.textContent=data.events.length?data.events.length+' torneios encontrados para “'+query+'”. A lista anterior foi substituída; escolha um torneio abaixo.':'Nenhum torneio encontrado. Resultados anteriores removidos; tente outro termo.';
  }catch(error){message.textContent=error.message+' A lista anterior foi mantida.';}finally{button.disabled=false;}
});
