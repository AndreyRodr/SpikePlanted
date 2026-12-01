const input=document.getElementById('event-query'),button=document.getElementById('search-event'),message=document.getElementById('search-status'),select=document.getElementById('event');
button.addEventListener('click',async()=>{
  if(input.value.trim().length<3){message.textContent='Digite ao menos 3 caracteres.';return;}
  button.disabled=true;message.textContent='Buscando torneios…';
  try{const response=await fetch('/api/events?q='+encodeURIComponent(input.value.trim()));const data=await response.json();if(!response.ok)throw new Error(data.error);for(const e of data.events){if(![...select.options].some(o=>o.value===String(e.id)))select.add(new Option(e.title,e.id),select.options[select.options.length-1]);}message.textContent=data.events.length?`${data.events.length} torneios encontrados. Escolha um no filtro abaixo e consulte.`:'Nenhum torneio encontrado. Tente um termo mais curto, como Americas.';}catch(error){message.textContent=error.message;}finally{button.disabled=false;}
});
