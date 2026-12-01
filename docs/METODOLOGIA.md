# SpikePlanted — metodologia e roteiro de defesa

## Aplicação das técnicas no produto

Esta documentação é de desenvolvimento e não é publicada no site. A interface não contém roteiro de apresentação ou guia de defesa.

- `src/similarity.js`: busca K vizinhos de um jogador no recorte recebido da API. Usa ACS, ADR, K/D, KAST, assistências/round e primeiras eliminações/round. Exclui perfis incompletos, duplicados e abaixo do mínimo de rounds. Padroniza por z-score, remove dimensões constantes e ordena por distância euclidiana. É recuperação por similaridade, não um classificador supervisionado: não alegamos acurácia ou treino/teste dessa busca. K controla quantos perfis retornam.
- `src/app.js`: aplica a busca após a consulta e a recalcula ao trocar jogador, K ou amostra. Alterar filtros invalida os resultados antigos. O Top do ranking não restringe o universo de vizinhos.
- `src/lab.js`: análise de partidas contextual ao evento. Só mostra o acervo/modelo quando o evento é 3218 e não há restrição regional adicional; outros eventos exibem indisponibilidade. O filtro de mapa e data afeta o acervo, não a avaliação dos modelos, cujo escopo é informado na tela.
- `ml/train.py`: Árvore/Random Forest e classificação KNN permanecem no experimento histórico avaliado abaixo. Não são utilizados para extrair estatísticas da API nem para classificar jogadores por similaridade.

O código do modelo e os resultados foram preservados; o antigo laboratório foi reformulado como análise de partidas, sem alterar artificialmente suas métricas. Ainda não existe treinamento sob demanda para qualquer torneio. O usuário precisa distinguir a busca de vizinhos do produto e o classificador KNN do experimento histórico.

## Pergunta do experimento

É possível classificar qual equipe vencerá um mapa utilizando apenas desempenho histórico anterior ao dia da série? A variável resposta é binária: A venceu (1), B venceu (0). A é a equipe de menor ID, para que a orientação não dependa do resultado. O ID nunca entra em X. A pergunta é condicional ao mapa conhecido; não prevemos escolha de mapas.

Este é um experimento exploratório: não um sistema validado para apostar ou prever temporadas. O ranking de jogadores e o pick rate de agentes são análises descritivas separadas, não resultados desses modelos.

## De onde vieram os dados?

Somente TheSpike. `data/source.json` é uma cópia do arquivo de respostas reais fornecido pelo usuário, com overview e results do evento 3218 (Champions 2024). O hash SHA-256 aparece em `data/processed/experiment.json`. Não alteramos o arquivo-fonte. A data de geração do relatório não é a data da coleta original, que não veio no snapshot.

A coleta adicional em `/events/3218/results?language=br` recebeu HTTP 403 neste ambiente e foi interrompida. Não contornamos o bloqueio nem inventamos dados. `ml/collect.py` é uma ferramenta opcional para coleta autorizada futura; seu cache não substitui automaticamente o snapshot utilizado neste experimento.

Há divergência de cobertura: 86 mapas nos resultados e 106 no overview. Usamos os 86 resultados validados para modelagem e séries temporais; mantemos contagens de agentes identificadas como outro agregado. Não corrigimos taxas inventando denominadores.

## KDD no código

| Etapa | Implementação | Por quê |
|---|---|---|
| Seleção | `valid_maps` | Somente evento escolhido, séries finalizadas e sem WO |
| Limpeza | `valid_maps` | Remove duplicatas, empates, placares ausentes/inconsistentes |
| Transformação | `build_features` | Constrói seis diferenças históricas A−B |
| Mineração | `run`, três estimadores | Aprende padrões supervisionados |
| Avaliação | `temporal_split`, GridSearchCV, `metrics` | Respeita tempo e separa escolha de parâmetros do teste |
| Interpretação | `/lab.html` | Compara baseline, matrizes, regras e limitações |

## Os seis atributos de entrada

Todos são calculados antes de atualizar o histórico do dia atual (UTC). Portanto, nenhum placar da série atual entra nas features.

1. `win_rate_diff`: diferença da taxa de vitórias em mapas, suavizada por `(vitórias + 1)/(mapas + 2)`.
2. `round_share_diff`: diferença de `(rounds vencidos + 1)/(rounds disputados + 2)`.
3. `map_win_rate_diff`: mesma taxa de vitórias, restrita ao mapa informado.
4. `recent_form_diff`: taxa suavizada nos cinco mapas mais recentes da equipe.
5. `experience_diff`: diferença de `log(1 + mapas anteriores)`.
6. `map_experience_diff`: diferença de `log(1 + mapas anteriores no mapa informado)`.

Suavização evita tratar 1 vitória em 1 jogo como evidência definitiva de 100%. Sem histórico, taxa 0,5. Isso é uma convenção explícita, não um resultado observado. Não usamos nomes, identificadores, placar atual ou target como atributos. O nome do mapa seleciona o histórico, mas não é codificado como feature categórica.

## Treino, validação e teste

Os primeiros aproximadamente 75% dos dias ficam no treino/desenvolvimento. O restante fica no teste final. É proporção de dias, não garantia de 75% dos mapas. Cada série fica inteira em um conjunto. Cinco folds temporais expansivos no treino escolhem hiperparâmetros usando F1 macro. As janelas têm o mesmo número de dias observados, não necessariamente a mesma duração no calendário.

O modelo fica congelado durante o teste. As features são atualizadas entre os dias conforme resultados anteriores ficam disponíveis — avaliação sequencial. Isso permite usar um resultado de um dia de teste anterior como histórico de um dia posterior, sem ajustar o modelo. A mesma regra se aplica aos folds internos. Os dados são de séries concluídas; usamos dias anteriores como aproximação conservadora de disponibilidade, pois não há timestamp de término no snapshot. Partidas que atravessam meia-noite são uma limitação não resolvida deste formato.

Não usamos split aleatório das aulas porque aqui existe dependência temporal. Equipes repetem entre treino e teste: não afirmamos generalização para equipes inéditas. As observações são correlacionadas por série/equipe; não tratamos 86 mapas como 86 experimentos independentes.

## Técnicas aplicadas

### Árvore de Decisão

`DecisionTreeClassifier`, critério Gini padrão, semente 123. Testamos profundidades 2, 3 e 5; mínimo por folha 3 ou 6. A árvore faz perguntas sobre as features e aprende folhas classificatórias. Profundidade reduzida e folhas maiores limitam complexidade. `export_text` publica regras aprendidas.

### Random Forest

`RandomForestClassifier`, 100 árvores, bootstrap padrão, `max_features="sqrt"`, profundidades 3/5, folhas 3/6, semente 123. Diferentes amostras e atributos reduzem correlação entre árvores. Na implementação scikit-learn, a predição usa a média das probabilidades das árvores. Importâncias de Gini não são efeitos causais.

### KNN

`Pipeline(StandardScaler(), KNeighborsClassifier())`. K em 1, 3, 5, 7, respeitando tamanho do menor fold. Pesos uniformes ou por distância; p=1 Manhattan ou p=2 Euclidiana. O scaler ajusta média/desvio apenas no treino de cada fold. Padronizar a base inteira antes de separar dados vazaria informação. KNN não é K-Means.

### Baseline

`DummyClassifier(strategy="most_frequent")`: prevê sempre a classe majoritária do treino. O método complexo só agrega evidência de valor se superar uma referência simples em dados não usados para escolher parâmetros. Publicamos inclusive quando isso não acontece.

## Métricas e leitura crítica

Acurácia, precisão, recall, F1 por classe, F1 macro, suporte e matriz de confusão são exportados para JSON e exibidos no site. Acurácia de treino muito maior que teste sugere sobreajuste, sem prová-lo isoladamente. A diagonal da matriz contém acertos. Linhas representam classe real e colunas, prevista. F1 macro atribui o mesmo peso às duas classes.

O modelo destacado é escolhido pelo F1 macro médio da validação, não pela maior acurácia de teste. Os três modelos são avaliados no mesmo teste para comparação previamente planejada; não reajustamos os modelos em função desses resultados. O desvio entre folds não é intervalo de confiança. Não altere seed ou corte temporal para melhorar artificialmente o número mostrado.

## Reprodução

```sh
python -m venv .venv
# Ative o ambiente virtual conforme seu sistema.
python -m pip install -r ml/requirements.txt
python ml/train.py --source data/source.json
python -m unittest discover -s ml -p 'test_*.py'
npm test
npm run build
```

O treino ocorre fora da Vercel. O deploy serve resultados estáticos auditáveis, sem instalar Python ou scikit-learn em uma função serverless. Mudar os filtros do explorador não retreina nem altera o experimento.

## Limitações e próximos estudos

Um único torneio, sem histórico anterior, equipes recorrentes, orientação A/B arbitrária e apenas dados de placares. Não há generalização garantida para outros patches ou eventos. As métricas não são probabilidades calibradas. A API é não oficial e pode ignorar parâmetros ou alterar formato; o explorador mostra resposta da fonte, não garante completude. Não há bans/vetos.

Uma expansão válida exige mais torneios, comprovação da disponibilidade temporal, contratos de filtros/paginação e uma nova janela de teste ainda não examinada. A tarefa de função de agente originalmente considerada foi adiada porque dependeria de coleta detalhada adicional; não a confundimos com este experimento de resultado de mapa.

## Relação com as aulas fornecidas

- Introdução e KDD (Aulas 2 e 3): seleção, limpeza, transformação, mineração e interpretação.
- Árvore de Decisão (Aula 4): regras, impureza, complexidade, matriz de confusão.
- Random Forest (Aula 6): ensemble, bootstrap, atributos aleatórios e comparação treino/teste.
- KNN (Aula 7): distância, K, escala, Pipeline, validação cruzada e métricas por classe.

Referências técnicas: https://scikit-learn.org/stable/common_pitfalls.html e https://scikit-learn.org/stable/modules/generated/sklearn.model_selection.TimeSeriesSplit.html . O ambiente de execução fica registrado no relatório; a versão usada foi fixada em requirements.
