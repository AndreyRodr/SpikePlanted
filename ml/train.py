"""Experimento supervisionado temporal do SpikePlanted (sem Colab).

python ml/train.py --source caminho/thespike_champions2024_amostras.json
KDD: seleção -> limpeza -> transformação -> mineração -> avaliação.
Não escolhemos hiperparâmetros usando o teste. Não usamos placares do mapa
previsto como entradas. Resultados do MESMO DIA também ficam fora das features.
"""
import argparse
from collections import Counter, defaultdict
from datetime import datetime, timezone
import hashlib
import json
from pathlib import Path

import numpy as np
import sklearn
from sklearn.dummy import DummyClassifier
from sklearn.ensemble import RandomForestClassifier
from sklearn.metrics import accuracy_score, classification_report, confusion_matrix, f1_score
from sklearn.model_selection import GridSearchCV, TimeSeriesSplit
from sklearn.neighbors import KNeighborsClassifier
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.tree import DecisionTreeClassifier, export_text

ROOT = Path(__file__).resolve().parents[1]
FEATURES = ["win_rate_diff", "round_share_diff", "map_win_rate_diff", "recent_form_diff", "experience_diff", "map_experience_diff"]
LABELS = ["B venceu", "A venceu"]


def valid_maps(source):
    """KDD/limpeza: unidade = mapa disputado; sem WO, placeholders ou duplicatas.

    A = menor ID de equipe (ordem determinística, independente do vencedor).
    Os IDs servem para relacionamento, nunca como variáveis de entrada.
    """
    output, seen, rejected = [], set(), Counter()
    matches = source["results"]["dados"]["results"]
    for match in matches:
        if match.get("isFinished") != 1 or match.get("forfeitTeamId") is not None:
            rejected["unfinished_or_wo"] += 1
            continue
        try:
            date = datetime.fromisoformat(match["startTime"]).astimezone(timezone.utc).isoformat()
            teams = {int(t["id"]): t["title"] for t in match["teams"]}
            if len(teams) != 2:
                raise ValueError("Duas equipes necessárias")
        except (ValueError, KeyError, TypeError):
            rejected["invalid_match"] += 1
            continue
        a, b = sorted(teams)
        for index, game in enumerate(match.get("maps", [])):
            key = (match["id"], index)
            if key in seen:
                rejected["duplicates"] += 1
                continue
            seen.add(key)
            try:
                scores = {int(s["teamId"]): s for s in game["scores"]}
                if len(game["scores"]) != 2 or set(scores) != {a, b}:
                    raise ValueError("Placar incompleto")
                sa, sb = float(scores[a]["score"]), float(scores[b]["score"])
                if not np.isfinite([sa, sb]).all() or min(sa, sb) < 0 or sa == sb:
                    raise ValueError("Placar inválido")
                if int(scores[a]["win"]) != int(sa > sb) or int(scores[b]["win"]) != int(sb > sa):
                    raise ValueError("Vencedor inconsistente")
                if not game.get("title"):
                    raise ValueError("Mapa ausente")
            except (ValueError, KeyError, TypeError):
                rejected["invalid_map"] += 1
                continue
            output.append(dict(match_id=match["id"], map_index=index, date=date, day=date[:10], map=game["title"], a=a, b=b, team_a=teams[a], team_b=teams[b], score_a=sa, score_b=sb, target=int(sa > sb)))
    return sorted(output, key=lambda r: (r["date"], r["match_id"], r["map_index"])), dict(rejected)


def build_feature_rows(games):
    """KDD/transformação: engenharia temporal de atributos sem olhar o futuro.

    Features são diferenças A-B; taxas (vitórias+1)/(jogos+2) usam suavização
    de Laplace: sem histórico, 0.5, e não uma taxa extrema baseada em 1 partida.
    O histórico é atualizado só APÓS montar todas as linhas de um dia UTC.
    Assim nenhum mapa de uma série é usado para prever outro da mesma série.
    Na fase de teste, resultados de dias de teste anteriores podem entrar no
    histórico: avaliação sequencial, modelo congelado, sem retreinamento.
    """
    history, map_history = defaultdict(list), defaultdict(list)
    rows = []
    def stats(team, map_name):
        h, mh = history[team], map_history[(team, map_name)]
        return np.array([
            (sum(x[0] for x in h)+1)/(len(h)+2),
            (sum(x[1] for x in h)+1)/(sum(x[2] for x in h)+2),
            (sum(x[0] for x in mh)+1)/(len(mh)+2),
            (sum(x[0] for x in h[-5:])+1)/(len(h[-5:])+2),
            np.log1p(len(h)), np.log1p(len(mh)),
        ])
    for day in sorted({g["day"] for g in games}):
        current = [g for g in games if g["day"] == day]
        for game in current:
            delta = stats(game["a"], game["map"]) - stats(game["b"], game["map"])
            rows.append({**game, **dict(zip(FEATURES, delta.tolist()))})
        for game in current:
            for team, score, won in [(game["a"], game["score_a"], game["target"]), (game["b"], game["score_b"], 1-game["target"])]:
                item = (won, score, game["score_a"] + game["score_b"])
                history[team].append(item)
                map_history[(team, game["map"])].append(item)
    return rows


def build_features(games):
    # DataFrame apenas nas ferramentas locais de exportação; não no servidor.
    import pandas as pd
    return pd.DataFrame(build_feature_rows(games))


def split_rows(rows):
    days=sorted({r['day'] for r in rows})
    if len(days)<10 or len(rows)<50:
        raise ValueError("Base insuficiente para este protocolo: requer 10 dias e 50 mapas")
    cutoff=max(6,int(len(days)*.75))
    train=[r for r in rows if r['day'] in days[:cutoff]]
    test=[r for r in rows if r['day'] in days[cutoff:]]
    folds=[]
    train_days=np.array(days[:cutoff])
    for a,b in TimeSeriesSplit(n_splits=5).split(train_days):
        ti=np.array([i for i,r in enumerate(train) if r['day'] in train_days[a]])
        vi=np.array([i for i,r in enumerate(train) if r['day'] in train_days[b]])
        assert max(train[i]['day'] for i in ti)<min(train[i]['day'] for i in vi)
        folds.append((ti,vi))
    assert {r['match_id'] for r in train}.isdisjoint(r['match_id'] for r in test)
    assert max(r['day'] for r in train)<min(r['day'] for r in test)
    return train,test,folds


def temporal_split(frame):
    import pandas as pd
    train,test,folds=split_rows(frame.to_dict('records'))
    return pd.DataFrame(train),pd.DataFrame(test),folds


def matrix(rows):
    return np.asarray([[r[f] for f in FEATURES] for r in rows],dtype=float)


def metrics(y, predicted):
    return {"accuracy": accuracy_score(y, predicted), "f1_macro": f1_score(y, predicted, labels=[0,1], average="macro", zero_division=0), "confusion": confusion_matrix(y, predicted, labels=[0,1]).tolist(), "classes": classification_report(y, predicted, labels=[0,1], target_names=LABELS, output_dict=True, zero_division=0)}


def analyze(source, source_hash):
    games, rejected = valid_maps(source)
    frame = build_feature_rows(games)
    train, test, folds = split_rows(frame)
    X, y = matrix(train), np.asarray([r["target"] for r in train])
    Xt, yt = matrix(test), np.asarray([r["target"] for r in test])
    # TÉCNICA 1 — CART: divisões que reduzem impureza de Gini.
    # Profundidade e mínimo por folha controlam complexidade/overfitting.
    # TÉCNICA 2 — Random Forest: bootstrap + atributos aleatórios por divisão;
    # a implementação sklearn combina probabilidades estimadas pelas árvores.
    # TÉCNICA 3 — KNN: distância entre históricos; StandardScaler APENAS no
    # treino de cada fold. Sem Pipeline, escalar antes da divisão vazaria dados.
    models = {
        "Árvore de Decisão": (DecisionTreeClassifier(random_state=123), {"max_depth": [2,3,5], "min_samples_leaf": [3,6]}),
        "Random Forest": (RandomForestClassifier(n_estimators=100, random_state=123, n_jobs=1), {"max_depth": [3,5], "min_samples_leaf": [3,6], "max_features": ["sqrt"]}),
        "KNN": (make_pipeline(StandardScaler(), KNeighborsClassifier()), {"kneighborsclassifier__n_neighbors": [k for k in [1,3,5,7] if k <= min(len(a) for a,_ in folds)], "kneighborsclassifier__weights": ["uniform","distance"], "kneighborsclassifier__p": [1,2]}),
    }
    searches = {}
    for name, (model, grid) in models.items():
        search = GridSearchCV(model, grid, cv=folds, scoring="f1_macro", n_jobs=1, error_score="raise")
        search.fit(X, y)
        searches[name] = search
    # Selecionamos o vencedor ANTES de consultar as métricas finais do teste.
    chosen = max(searches, key=lambda name: searches[name].best_score_)
    reports = []
    for name, search in searches.items():
        estimator = search.best_estimator_
        report = {"name": name, "selected": name == chosen, "params": search.best_params_, "cv_f1_macro": search.best_score_, "cv_std": float(search.cv_results_["std_test_score"][search.best_index_]), "train": metrics(y, estimator.predict(X)), "test": metrics(yt, estimator.predict(Xt))}
        report["predictions"] = [{"match_id": int(row["match_id"]), "map": row["map"], "date": row["day"], "team_a": row["team_a"], "team_b": row["team_b"], "actual": int(row["target"]), "predicted": int(pred)} for row, pred in zip(test, estimator.predict(Xt))]
        report["cv_candidates"] = [{"params": params, "mean_f1": float(mean), "std_f1": float(std)} for params, mean, std in zip(search.cv_results_["params"], search.cv_results_["mean_test_score"], search.cv_results_["std_test_score"])]
        if hasattr(estimator, "feature_importances_"):
            report["importances"] = dict(zip(FEATURES, estimator.feature_importances_.tolist()))
        if name == "Árvore de Decisão":
            report["rules"] = export_text(estimator, feature_names=FEATURES, decimals=3)
        reports.append(report)
    baseline = DummyClassifier(strategy="most_frequent").fit(X,y)
    reports.append({"name":"Baseline (classe majoritária)", "selected":False, "params":{"strategy":"most_frequent"}, "train":metrics(y,baseline.predict(X)), "test":metrics(yt,baseline.predict(Xt))})
    overview = source["overview"]["dados"]
    summary = {"event_id":source["results"]["dados"]["id"], "event":source["results"]["dados"]["title"], "generated_at":datetime.now(timezone.utc).isoformat(), "source_sha256":source_hash, "sklearn_version":sklearn.__version__, "features":FEATURES, "labels":LABELS, "selected_model":chosen, "rows":len(frame), "matches":len({r["match_id"] for r in frame}), "train_rows":len(train), "test_rows":len(test), "train_matches":len({r["match_id"] for r in train}), "test_matches":len({r["match_id"] for r in test}), "train_period":[min(r["day"] for r in train),max(r["day"] for r in train)], "test_period":[min(r["day"] for r in test),max(r["day"] for r in test)], "train_classes":{str(k):int(v) for k,v in Counter(y).items()}, "test_classes":{str(k):int(v) for k,v in Counter(yt).items()}, "folds":[{"train_rows":len(a),"validation_rows":len(b),"train_end":max(train[i]["day"] for i in a),"validation_start":min(train[i]["day"] for i in b)} for a,b in folds], "rejected":rejected, "audit":{"maps_in_results":len(games),"maps_in_overview":overview.get("totalMapCount"),"mismatch":len(games)!=overview.get("totalMapCount")}, "models":reports}
    snapshot={"event_id":summary["event_id"],"event":summary["event"],"source_url":source["results"]["url"],"source_sha256":summary["source_sha256"],"period":[min(r["day"] for r in frame),max(r["day"] for r in frame)],"maps":games,"agentCounts":overview["agentCounts"],"mapCounts":overview["mapCounts"],"topPlayers":overview.get("topPlayers",[]),"audit":summary["audit"]}
    return summary, snapshot, searches[chosen].best_estimator_, train, test

def run(source_path):
    import pandas as pd
    raw=source_path.read_bytes()
    summary,snapshot,_,frame_train,frame_test=analyze(json.loads(raw),hashlib.sha256(raw).hexdigest())
    out=ROOT/"data"/"processed"
    out.mkdir(parents=True,exist_ok=True)
    pd.DataFrame(frame_train+frame_test).to_csv(out/"features.csv",index=False)
    (out/"experiment.json").write_text(json.dumps(summary,ensure_ascii=False,indent=2,allow_nan=False))
    (out/"snapshot.json").write_text(json.dumps(snapshot,ensure_ascii=False,indent=2,allow_nan=False))
    print(json.dumps({"rows":summary["rows"],"selected":summary["selected_model"]},ensure_ascii=False))


if __name__ == "__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("--source",type=Path,default=ROOT/"data"/"source.json")
    run(parser.parse_args().source)
