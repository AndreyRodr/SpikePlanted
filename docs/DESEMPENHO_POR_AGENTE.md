# Desempenho esperado por agente

A pergunta é: entre os agentes já usados pelo jogador, como foi seu ACS neste mapa e qual ACS um modelo consegue estimar para uma nova observação? Não inferimos estilo pela classe do agente. ACS não mede toda a contribuição à equipe e comparação observacional não demonstra benefício causal de trocar de agente.

## O que funciona em cada etapa

A interface consulta `/api/player-agents?event=ID&map=ID`, busca resultados do evento e estatísticas por partida. Exibe ACS médio, mediana, média de até cinco registros recentes e tamanho de amostra. O seletor de jogador vem dos registros individuais coletados, não de uma tabela agregada de ranking.

A coleta web é limitada às 24 séries mais recentes daquele mapa, a 48 segundos e a uma chamada por segundo. Timeout e dados ausentes geram cobertura parcial explícita. 401/403/429 interrompem a consulta sem repetir bloqueios. A cobertura inclui séries e registros jogador-mapa (dez esperados por mapa). Cobertura do endpoint de resultados também pode ser incompleta; não garantimos toda a carreira ou todo o torneio.

A normalização aceita somente partidas concluídas sem WO, um agente por jogador-mapa, ACS numérico finito e placar compatível com resultados. Não usa `allMaps`, não troca faltantes por zero e não conta duas vezes jogador/partida/mapa. Registros ambíguos não entram. Os dados exportados do site permitem reproduzir o treino do mesmo recorte.

## Reproduzir coleta e treino

```bash
python -m pip install -r ml/requirements.txt
python ml/collect.py --event 3218
node scripts/export_agent_history.mjs 3218
python ml/agent_regression.py --source data/agent-history.json
npm test
python -m unittest discover -s ml -p 'test_*.py'
npm run build
```

Alternativamente, use o JSON do botão **Exportar histórico** como `--source`. O treino acontece fora da Vercel; publique `data/processed/agent-performance.json` junto ao próximo build. Nenhuma inferência pesada é executada no navegador. O cache bruto fica fora do Git. O artefato inicial contém zero modelos porque ainda não há observações individuais verificadas neste repositório; o snapshot agregado existente não serve para este alvo. Não há dados artificiais no produto.

## Avaliação temporal

Cada modelo pertence a um torneio × jogador × mapa; não se reutiliza previsão de outro recorte. Entradas: agente (one-hot), média anterior com esse agente, média dos últimos cinco registros com ele, quantidade de usos, média anterior do jogador no mapa e média dos seus últimos cinco registros no mapa. Os atributos nunca usam o ACS da observação prevista nem dados do mesmo dia UTC. Equipe, adversário e patch ainda não são atributos, uma limitação explícita do experimento inicial.

Cada observação elegível exige cinco usos anteriores daquele agente no mapa. Para avaliar, exigimos pelo menos 40 observações elegíveis, dez dias distintos e ao menos cinco observações em cada partição. Isso é um critério operacional conservador, não garantia estatística. Torneios curtos provavelmente só permitirão comparação histórica.

Os dias são divididos cronologicamente em aproximadamente 60% treino, 20% validação e 20% teste. A proporção de observações pode variar. Árvore (profundidade 3, folha mínima 5), Random Forest (150 árvores, profundidade 4, folha mínima 5) e KNN (K=5) usam configurações fixas. Encoder e escala são ajustados somente na partição de treino. O algoritmo é escolhido pelo menor MAE de validação, reajustado em treino+validação e avaliado uma única vez no teste.

A referência é a média do ACS histórico anterior do jogador naquele mapa e torneio. A avaliação simula previsão sequencial por dia: observações de dias anteriores do teste podem alimentar atributos de dias posteriores, mas não reajustam o modelo durante o teste. Isso não é uma previsão de todo o torneio feita no dia inicial.

Publicamos estimativas somente se o modelo superar essa referência tanto na validação quanto no teste. Empate mantém a previsão indisponível. O relatório expõe MAE, RMSE, tamanho e período do teste. MAE é erro em pontos de ACS, não acurácia ou intervalo de confiança. Após a avaliação, o modelo escolhido é reajustado com todas as observações elegíveis para estimar o próximo dia após o snapshot. Só há previsão para agentes com cinco usos no histórico. Se a consulta trouxer dados posteriores ao snapshot, a interface pede atualização e oculta a estimativa antiga.

Diferenças pequenas entre estimativas não demonstram superioridade de agente. Seleção de agente, adversários, patch, composição e evolução do jogador podem enviesar os números. Histórico parcial ou curto pode impedir uma conclusão útil. Regressão é diferente do experimento de classificação existente e deve ser apresentada assim na atividade acadêmica.

## Validação atual

Testes usam fixtures explicitamente sintéticas, somente para verificar contratos e vazamento temporal. A consulta direta de estatísticas reais retornou HTTP 403 no ambiente de implementação; não contornamos o bloqueio. É necessário validar a coleta real e sua cobertura na preview antes de promover a funcionalidade. Nenhum MAE real ou previsão real foi alegado com esses testes.
