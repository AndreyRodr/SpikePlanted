# SpikePlanted

Dashboard web acadêmico de VALORANT. Fonte única: API pública não oficial da THESPIKE.GG. Sem vetos ou bans.

## Executar e publicar

Node.js 22 ou superior. Sem dependências de produção. `npm test` executa testes unitários; `npm run build` gera `public/`. Importe este repositório na Vercel (preset Other): a configuração está em `vercel.json`. A função `api/stats.js` é executada no servidor, sem tokens. Um servidor estático isolado não executa essa função.

O deploy integrado ao GitHub permite alterar o código por commits e receber novas versões na Vercel. Nunca publicar segredos ou arquivos `.env`.

## Estrutura

- `src/`: interface responsiva, filtros, gráficos, tabela e CSV.
- `src/analytics.js`: transformação e ranking comentados.
- `api/stats.js`: rotas permitidas, validação, timeout e cache CDN de cinco minutos.
- `test/`: testes de normalização, ordenação e contrato do servidor (rede simulada).

## Escopo e limitações

Primeira versão: jogadores, agentes, mapas e equipes. Torneios conhecidos e entrada por ID; mapa e região Brazil (5), conforme testes fornecidos. Outros IDs regionais não foram inventados. Região do evento não equivale a liga VCT. Combinações de filtros devem ser conferidas com a interface da fonte; não há garantia de cobertura histórica completa. Para respostas com múltiplas páginas, a interface avisa que o ranking é parcial. Não deduzimos bans de ausência de mapas.

Números ausentes são excluídos do ranking, não substituídos por zero. Taxas são da fonte, sem média entre recortes. Não há dados fictícios nem fallback silencioso. Equipes associadas a jogadores podem representar o vínculo atual.

## Parte acadêmica

Seleção, tratamento, transformação e interpretação são etapas do KDD. Rankings são análise descritiva, não mineração preditiva. Árvore de Decisão, Random Forest e KNN **ainda não implementados**: dependem da coleta detalhada, definição justificada de rótulos, divisão sem vazamento e avaliação. Essa migração preserva espaço para implementar modelos offline e publicar resultados verificáveis, sem treinar durante uma requisição web.

Antes de ampliar coleta pública: verificar termos de uso, limites e disponibilidade da fonte; não contornar bloqueios 401/403/429. Cache CDN não é um limitador global de requisições.
