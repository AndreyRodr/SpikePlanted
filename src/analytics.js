// KDD — transformação: strings numéricas viram números; ausência não vira zero.
export function numeric(value){
  if(value===null || value===undefined || String(value).trim()==='') return null;
  const number=Number(value);return Number.isFinite(number)?number:null;
}
// Análise descritiva, NÃO aprendizado de máquina. O mínimo de amostra reduz
// rankings dominados por participações muito curtas, sem eliminar todo viés.
export function rank(rows,metric,sample,min=0){
  return rows.filter(row=>numeric(row[metric])!==null && (min===0 || (numeric(row[sample])??-1)>=min))
    .slice().sort((a,b)=>numeric(b[metric])-numeric(a[metric]) || (numeric(b[sample])??0)-(numeric(a[sample])??0));
}
