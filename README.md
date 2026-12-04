# SpikePlanted

Dashboard web acadêmico de VALORANT. Fonte única: API pública não oficial da THESPIKE.GG. Sem vetos ou bans.

## Executar e publicar

Node.js 22 ou superior. Sem dependências de produção. `npm test` executa testes unitários; `npm run build` gera `public/`. Importe este repositório na Vercel (preset Other): a configuração está em `vercel.json`. A função `api/stats.js` é executada no servidor, sem tokens. Um servidor estático isolado não executa essa função.

O deploy integrado ao GitHub permite alterar o código por commits e receber novas versões na Vercel. Nunca publicar segredos ou arquivos `.env`.

## Estrutura

- `src/`: interface responsiva, filtros, gráficos, tabela e CSV.
- `src/analytics.js`: transformação e ranking comentados.
- `src/similarity.js`: jogadores semelhantes por distância euclidiana padronizada, no recorte atual (busca de K vizinhos, não classificação).
- `api/stats.js`: rotas permitidas, validação, timeout e cache CDN de cinco minutos.
- `test/`: testes de normalização, ordenação e contrato do servidor (rede simulada).
- `api/events.js`: busca por nome de torneio na TheSpike.
- `ml/train.py`: experimento temporal comentado com Árvore, Random Forest e KNN.
- `data/source.json`: snapshot real fornecido, preservado para reprodução.
- `data/processed/`: base de features, relatório e acervo publicados.
- `docs/METODOLOGIA.md`: justificativas, limites e roteiro para apresentação.

## Escopo e limitações

Primeira versão: jogadores, agentes, mapas e equipes. Torneios conhecidos e entrada por ID; mapa e região Brazil (5), conforme testes fornecidos. Outros IDs regionais não foram inventados. Região do evento não equivale a liga VCT. Combinações de filtros devem ser conferidas com a interface da fonte; não há garantia de cobertura histórica completa. Para respostas com múltiplas páginas, a interface avisa que o ranking é parcial. Não deduzimos bans de ausência de mapas.

Números ausentes são excluídos do ranking, não substituídos por zero. Taxas são da fonte, sem média entre recortes. Não há dados fictícios nem fallback silencioso. Equipes associadas a jogadores podem representar o vínculo atual.

## Parte acadêmica

A interface principal prioriza rankings e jogadores semelhantes no torneio/mapa/região consultados. A seção de análise de partidas (`/lab.html`, mantida para compatibilidade de links) recebe o evento selecionado e só apresenta o modelo histórico quando há cobertura validada. Outros eventos ou restrições regionais exibem indisponibilidade, sem reaproveitar resultados de outro recorte. Não há guia de apresentação/defesa no site; explicações extensas ficam em `docs/` e no código.

O experimento preservado classifica o vencedor de mapas usando históricos anteriores ao dia da série. São 86 mapas do Champions 2024: 60 de treino e 26 de teste. Árvore, Random Forest e classificação KNN foram treinados com scikit-learn e cinco folds temporais. O KNN escolhido na validação obteve 50% de acurácia de teste. Não confundir esse classificador com a busca por vizinhos no dashboard, que não prevê rótulos nem possui uma acurácia de classificação. As métricas dos modelos avaliam todos os mapas de teste do evento; os filtros visuais de mapa/data só afetam o acervo.

O acervo histórico permite filtrar mapas por data e mapa; agentes são agregados do torneio e não respondem ao filtro de data. A fonte tem 86 mapas nos resultados e 106 no resumo: o site evidencia essa divergência. Não confundimos snapshot histórico com consulta ao vivo.

Para reproduzir: instale `ml/requirements.txt`, execute `python ml/train.py --source data/source.json` e `python -m unittest discover -s ml -p 'test_*.py'`. Depois `npm test` e `npm run build`. O treino não é executado na Vercel. Consulte `docs/METODOLOGIA.md` para detalhes e relação com as aulas.

Antes de ampliar coleta pública: verificar termos de uso, limites e disponibilidade da fonte; não contornar bloqueios 401/403/429. Cache CDN não é um limitador global de requisições.

## Simular um confronto

Em **Análise de partidas**, o formulário **Simular um confronto** executa o KNN exportado para duas equipes e um mapa do Champions 2024. A data da simulação precisa ser posterior ao treino e não pode exceder o dia seguinte ao acervo. Somente resultados de dias anteriores entram nos atributos; as duas equipes precisam ter histórico no mapa.

O resultado exibe a equipe estimada, os seis fatores históricos e os confrontos de treino mais próximos que sustentam a decisão. Não são probabilidades calibradas nem previsões da forma atual. O modelo continua com 50% de acertos nos 26 mapas de teste; os filtros do acervo não recalculam esse desempenho.

Para reproduzir o artefato: `python ml/export_match_model.py`, depois `npm test` e `npm run build`. O exportador usa os parâmetros já selecionados em `experiment.json`, ajusta o scaler e o KNN somente nos 60 mapas de treino e confere todas as previsões de teste antes de salvar `match-model.json`. O teste JavaScript compara as seis features e as 26 classificações com o Python. Se a fonte ou o modelo selecionado mudar, a exportação recusa dados incompatíveis.
