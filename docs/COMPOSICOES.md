# Explorador de composições

O painel usa o torneio e o mapa selecionados no dashboard. A coleta é explícita, pois exige consultar várias equipes. Não combina estatísticas individuais para inventar uma composição.

## Fonte e validação

`api/compositions.js` consulta `/events/{event}/results?language=en` e identifica as equipes com partidas finalizadas, sem WO, no mapa solicitado. Consulta então `/teams/{team}/stats/data?event={event}&map={map}`. Os registros de `matches` trazem `agentComposition`, mapa e placares; `agentsCompositions` fornece os nomes dos agentes.

Um registro só entra se sua partida existir nos resultados do evento, o mapa corresponder ao filtro, os cinco agentes forem distintos e conhecidos e o placar/vitória da equipe coincidir com o resultado do torneio. Deduplicação por partida + equipe; mapas repetidos na mesma série são excluídos por ambiguidade.

## Técnica aplicada

Seleção, limpeza e transformação fazem parte da preparação KDD. A chave de agrupamento é o conjunto ordenado de IDs dos cinco agentes. Cada participação de equipe em um mapa conta uma utilização. A taxa é 100 × vitórias / utilizações; não é média de percentuais. Composições espelhadas somam duas utilizações e uma vitória. O ranking usa taxa decrescente e depois amostra decrescente. O mínimo padrão é três utilizações.

É análise descritiva, não classificação supervisionada ou previsão. O desempenho observado pode refletir equipes, adversários, patch e amostras pequenas; não demonstra causalidade nem identifica uma composição universalmente melhor.

## Cobertura e operação

O painel informa participações verificadas/esperadas e equipes consultadas/previstas. Falhas e limite de tempo podem gerar cobertura parcial explicitamente sinalizada. Limite de 32 equipes, coleta sequencial com intervalo, orçamento de 48 segundos, sem retry para bloqueios, cache de 15 minutos. Trocar torneio ou mapa invalida a visualização anterior. A cobertura se refere aos resultados retornados pela fonte, não a uma garantia de completude do torneio real.

Teste integrado em 01/12/2026: evento 3218, Haven (3), oito equipes, 18/18 participações verificadas. Os testes automatizados cobrem deduplicação, composições espelhadas, contaminação por outros recortes, agentes incompletos, placares divergentes, WO e validação dos filtros.
