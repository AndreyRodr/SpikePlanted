const $=id=>document.getElementById(id);
let data=null,version=0,controller;
function clear(){version++;controller?.abort();data=null;$('composition-results').replaceChildren();$('load-compositions').disabled=false;$('composition-status').textContent='Selecione um torneio e mapa e clique em Analisar composições.';}
for(const id of ['event','custom-event','map'])$(id).addEventListener('change',clear);
function render(){
 $('composition-results').replaceChildren();if(!data)return;
 const minimum=Math.max(1,Number($('composition-min').value)||1),rows=data.rows.filter(r=>r.played>=minimum);
 $('composition-status').textContent=data.event+' · '+data.map+' — '+data.covered+'/'+data.expected+' participações de equipe-mapa verificadas; '+data.teamsChecked+'/'+data.teamsTotal+' equipes consultadas. '+(data.covered<data.expected?'Cobertura parcial: ranking apenas dos registros disponíveis. ':'')+rows.length+' composições com pelo menos '+minimum+' utilizações.';
 for(const row of rows){const card=document.createElement('article');card.className='composition-card';const title=document.createElement('h3');title.textContent=row.agents.map(a=>a.title).join(' · ');const stats=document.createElement('p');stats.textContent=row.winRate.toFixed(1)+'% de vitórias · '+row.won+' vitórias / '+row.played+' utilizações · '+row.teams+' equipe(s)';card.append(title,stats);$('composition-results').append(card);}
 if(!rows.length){const empty=document.createElement('p');empty.textContent=data.covered?'Nenhuma composição atingiu a amostra mínima. Reduza o filtro para explorar a amostra.':'Não há composições verificadas neste recorte. Isso não prova que não houve partidas.';$('composition-results').append(empty);}
}
$('composition-min').addEventListener('input',render);
$('load-compositions').addEventListener('click',async()=>{
 clear();const event=$('event').value==='custom'?$('custom-event').value:$('event').value,map=$('map').value;
 if(!/^[1-9]\d*$/.test(event)||!map){$('composition-status').textContent='Escolha um torneio específico e um mapa nos filtros acima.';return;}
 const ticket=version;controller=new AbortController();$('load-compositions').disabled=true;$('composition-status').textContent='Consultando composições e conferindo resultados. Aguarde até um minuto…';
 try{const response=await fetch('/api/compositions?'+new URLSearchParams({event,map}),{signal:controller.signal});const result=await response.json();if(ticket!==version)return;if(!response.ok)throw new Error(result.error||'Falha na coleta.');data=result;render();}
 catch(error){if(ticket===version&&error.name!=='AbortError')$('composition-status').textContent=error.message;}
 finally{if(ticket===version)$('load-compositions').disabled=false;}
});
