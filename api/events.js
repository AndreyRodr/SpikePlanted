// Busca acionada por clique; sem coleta em loop ou enumeração de IDs.
export default async function handler(req,res){
  if(req.method!=='GET')return res.status(405).json({error:'Método não permitido.'});
  const q=new URL(req.url,'https://spikeplanted.local').searchParams.get('q')?.trim();
  if(!q||q.length<3||q.length>100)return res.status(400).json({error:'Digite entre 3 e 100 caracteres.'});
  const url=new URL('https://api.thespike.gg/quick-search');url.searchParams.set('q',q);url.searchParams.set('searchFor[]','event');
  try{
    const response=await fetch(url,{headers:{Accept:'application/json'},signal:AbortSignal.timeout(15000)});
    if(!response.ok)return res.status(response.status===429?429:502).json({error:`Busca indisponível: HTTP ${response.status}.`});
    const data=await response.json();if(!Array.isArray(data))throw new Error('Resposta inválida');
    res.setHeader('Cache-Control','public, s-maxage=600');
    return res.status(200).json({events:data.filter(e=>e.type==='events'&&Number.isInteger(e.id)&&typeof e.title==='string').map(({id,title})=>({id,title}))});
  }catch{return res.status(502).json({error:'Não foi possível buscar os eventos.'});}
}
