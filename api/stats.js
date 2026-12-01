// A origem e as rotas são fixas: não é um proxy aberto para URLs arbitrárias.
const sections = new Set(['players','agents','maps','teams']);
export default async function handler(req,res) {
  if(req.method !== 'GET') return res.status(405).json({error:'Método não permitido.'});
  const query=new URL(req.url,'https://spikeplanted.local').searchParams;
  const section=query.get('section') || 'players';
  if(!sections.has(section)) return res.status(400).json({error:'Seção inválida.'});
  const upstream=new URL(`https://api.thespike.gg/stats/${section}`);
  for(const key of ['event','region','map']) {
    const value=query.get(key);
    if(value && !/^\d{1,8}(,\d{1,8})*$/.test(value)) return res.status(400).json({error:'Filtro inválido.'});
    if(value) upstream.searchParams.set(key,value);
  }
  if(section==='players') upstream.searchParams.set('rounds','0');
  try {
    const response=await fetch(upstream,{headers:{Accept:'application/json'},signal:AbortSignal.timeout(15000)});
    // Não contornar bloqueios nem repetir automaticamente respostas 403/429.
    if(!response.ok) return res.status(response.status===429?429:502).json({error:`TheSpike respondeu HTTP ${response.status}. Tente novamente mais tarde.`});
    const data=await response.json();
    const rows=Array.isArray(data)?data:data.players;
    if(!Array.isArray(rows)) throw new Error('Formato não reconhecido');
    res.setHeader('Cache-Control','public, s-maxage=300, stale-while-revalidate=600');
    return res.status(200).json({rows,pageCount:data.pageCount??null,source:upstream.href,collectedAt:new Date().toISOString()});
  } catch {return res.status(502).json({error:'Não foi possível obter JSON válido da TheSpike. Nenhum dado foi inventado.'});}
}
