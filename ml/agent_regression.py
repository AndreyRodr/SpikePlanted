"""ACS individual: histórico por jogador/agente/mapa e avaliação temporal.

Entrada: JSON {records: [...]} produzido por export_agent_history.mjs ou pelo site.
Uso: python ml/agent_regression.py --source data/agent-history.json
Sem dados suficientes, publica somente histórico; nunca gera exemplos fictícios.
"""
import argparse
import json
from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path
import numpy as np
from sklearn.compose import ColumnTransformer
from sklearn.preprocessing import OneHotEncoder, StandardScaler
from sklearn.pipeline import make_pipeline
from sklearn.tree import DecisionTreeRegressor
from sklearn.ensemble import RandomForestRegressor
from sklearn.neighbors import KNeighborsRegressor
from sklearn.metrics import mean_absolute_error, mean_squared_error

ROOT = Path(__file__).resolve().parents[1]
MIN_AGENT = 5
MIN_ROWS = 40


def validate(records):
    """Deduplica sem unir agentes conflitantes para a mesma observação."""
    by_key = {}
    conflicts = set()
    for row in records:
        try:
            r = dict(row)
            for name in ('matchId', 'eventId', 'mapId', 'playerId', 'agentId'):
                value = float(r[name])
                if not value.is_integer() or value <= 0:
                    raise ValueError(name)
                r[name] = int(value)
            if r['acs'] is None or isinstance(r['acs'], bool) or str(r['acs']).strip() == '':
                raise ValueError('acs')
            r['acs'] = float(r['acs'])
            if not np.isfinite(r['acs']) or r['acs'] < 0:
                raise ValueError('acs')
            date = datetime.fromisoformat(r['date'].replace('Z', '+00:00'))
            if date.tzinfo is None:
                raise ValueError('timezone')
            r['date'] = date.astimezone(timezone.utc).isoformat()
            r['day'] = r['date'][:10]
            key = (r['matchId'], r['mapId'], r['playerId'])
            if key in by_key and (by_key[key]['acs'], by_key[key]['agentId'], by_key[key]['date']) != (r['acs'], r['agentId'], r['date']):
                conflicts.add(key)
            by_key[key] = r
        except (ValueError, TypeError, KeyError):
            continue
    return sorted((r for key, r in by_key.items() if key not in conflicts), key=lambda r: (r['day'], r['matchId']))


def features(prior, agent_id):
    own = [r['acs'] for r in prior if r['agentId'] == agent_id]
    all_acs = [r['acs'] for r in prior]
    if len(own) < MIN_AGENT:
        return None
    # Médias, experiência e momento calculados só com dias anteriores.
    return [str(agent_id), np.mean(own), np.mean(own[-5:]), len(own), np.mean(all_acs), np.mean(all_acs[-5:])]


def temporal_rows(records):
    out = []
    by_day = defaultdict(list)
    for r in records:
        by_day[r['day']].append(r)
    prior = []
    for day in sorted(by_day):
        for r in by_day[day]:
            x = features(prior, r['agentId'])
            if x is not None:
                out.append({'day': day, 'x': x, 'y': r['acs'], 'baseline': float(np.mean([p['acs'] for p in prior]))})
        # Nem outros mapas do mesmo dia vazam para os atributos.
        prior.extend(by_day[day])
    return out


def pipeline(kind):
    preprocess = ColumnTransformer([
        ('agent', OneHotEncoder(handle_unknown='ignore', sparse_output=False), [0]),
        ('history', StandardScaler(), [1, 2, 3, 4, 5])])
    estimator = {
        'Árvore': lambda: DecisionTreeRegressor(max_depth=3, min_samples_leaf=5, random_state=42),
        'Random Forest': lambda: RandomForestRegressor(n_estimators=150, max_depth=4, min_samples_leaf=5, random_state=42, n_jobs=1),
        'KNN': lambda: KNeighborsRegressor(n_neighbors=5, weights='uniform'),
    }[kind]()
    return make_pipeline(preprocess, estimator)


def xy(rows):
    return np.array([r['x'] for r in rows], dtype=object), np.array([r['y'] for r in rows])


def evaluate(records):
    rows = temporal_rows(records)
    days = sorted({r['day'] for r in rows})
    unavailable = {'status': 'insufficient', 'reason': 'Amostra insuficiente para avaliar regressão temporal.', 'eligibleRows': len(rows)}
    if len(rows) < MIN_ROWS or len(days) < 10:
        return unavailable, None
    cut1, cut2 = days[int(len(days)*.6)], days[int(len(days)*.8)]
    train = [r for r in rows if r['day'] < cut1]
    val = [r for r in rows if cut1 <= r['day'] < cut2]
    test = [r for r in rows if r['day'] >= cut2]
    if min(len(train), len(val), len(test)) < 5:
        return unavailable, None
    xt, yt = xy(train)
    xv, yv = xy(val)
    xe, ye = xy(test)
    scores = {}
    for name in ('Árvore', 'Random Forest', 'KNN'):
        model = pipeline(name).fit(xt, yt)
        scores[name] = float(mean_absolute_error(yv, model.predict(xv)))
    winner = min(scores, key=scores.get)
    # Escolha pela validação; teste nunca escolhe algoritmo ou hiperparâmetro.
    x_fit, y_fit = xy(train + val)
    fitted = pipeline(winner).fit(x_fit, y_fit)
    predictions = fitted.predict(xe)
    mae = float(mean_absolute_error(ye, predictions))
    baseline = float(mean_absolute_error(ye, [r['baseline'] for r in test]))
    val_baseline = float(mean_absolute_error(yv, [r['baseline'] for r in val]))
    accepted = scores[winner] < val_baseline and mae < baseline
    report = {'status': 'validated' if accepted else 'baseline_preferred', 'model': winner,
              'mae': mae, 'rmse': float(np.sqrt(mean_squared_error(ye, predictions))),
              'baselineMAE': baseline, 'validationMAE': scores, 'validationBaselineMAE': val_baseline,
              'trainRows': len(train), 'validationRows': len(val), 'testRows': len(test),
              'testStart': cut2, 'testEnd': test[-1]['day'], 'eligibleRows': len(rows)}
    if not accepted:
        report['reason'] = 'O modelo não superou a média histórica na validação e no teste.'
        return report, None
    # Após avaliar, refaz o modelo com todo o histórico para o próximo dia.
    x, y = xy(rows)
    return report, pipeline(winner).fit(x, y)


def build(records):
    groups = defaultdict(list)
    for r in validate(records):
        # Torneio também delimita o recorte, evitando mostrar previsão de outro evento.
        groups[(r['eventId'], r['playerId'], r['mapId'])].append(r)
    results = []
    for (event, player, map_id), rs in sorted(groups.items()):
        report, model = evaluate(rs)
        agents = []
        for agent_id in sorted({r['agentId'] for r in rs}):
            own = [r for r in rs if r['agentId'] == agent_id]
            x = features(rs, agent_id)
            agents.append({'agentId': agent_id, 'agent': own[-1]['agent'], 'maps': len(own),
                           'mean': float(np.mean([r['acs'] for r in own])),
                           'expectedACS': float(model.predict(np.array([x], dtype=object))[0]) if model is not None and x is not None else None})
        results.append({'eventId': event, 'playerId': player, 'player': rs[-1]['player'], 'mapId': map_id,
                        'map': rs[-1]['map'], 'first': rs[0]['date'], 'last': rs[-1]['date'],
                        'evaluation': report, 'agents': agents})
    return {'schemaVersion': 1, 'generatedAt': datetime.now(timezone.utc).isoformat(), 'minimumAgentMaps': MIN_AGENT,
            'scope': 'Histórico coletado por torneio, jogador e mapa. Não representa carreira completa.',
            'groups': results}


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--source', type=Path, required=True)
    parser.add_argument('--output', type=Path, default=ROOT / 'data/processed/agent-performance.json')
    args = parser.parse_args()
    source = json.loads(args.source.read_text())
    report = build(source['records'])
    report['coverage'] = source.get('coverage')
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(report, ensure_ascii=False, indent=2, allow_nan=False)+'\n')
    print(f"{len(report['groups'])} recortes; {sum(g['evaluation']['status']=='validated' for g in report['groups'])} com previsão validada.")
