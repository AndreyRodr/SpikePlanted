"""Treina e serializa somente o histórico do torneio solicitado."""
import hashlib
import json
from .train import analyze, valid_maps, build_feature_rows, split_rows, matrix, FEATURES

class InsufficientHistory(ValueError):
    pass


def export_model(estimator, report, train, test):
    # Aceita DataFrames somente para compatibilidade com testes/ferramentas locais.
    train=train.to_dict('records') if hasattr(train,'to_dict') else train
    test=test.to_dict('records') if hasattr(test,'to_dict') else test
    model={'schemaVersion':2,'eventId':report['event_id'],'sourceHash':report['source_sha256'],
           'name':report['selected_model'],'features':FEATURES,'trainEnd':report['train_period'][1],
           'testAccuracy':next(m['test']['accuracy'] for m in report['models'] if m['selected']),
           'testCount':len(test),'classes':[int(c) for c in estimator.classes_]}
    if report['selected_model']=='KNN':
        scaler,knn=estimator.steps[0][1],estimator.steps[1][1]
        model.update(kind='knn',mean=scaler.mean_.tolist(),scale=scaler.scale_.tolist(),
                     params={k:knn.get_params()[k] for k in ['n_neighbors','weights','p']},
                     samples=[{'x':x.tolist(),'target':int(r['target']),'date':r['day'],'map':r['map'],'teamA':r['team_a'],'teamB':r['team_b'],'matchId':int(r['match_id'])} for r,x in zip(train,scaler.transform(matrix(train)))])
    else:
        def tree_data(tree):
            t=tree.tree_
            return {'left':t.children_left.tolist(),'right':t.children_right.tolist(),
                    'feature':t.feature.tolist(),'threshold':t.threshold.tolist(),
                    'value':[v[0].tolist() for v in t.value]}
        trees=estimator.estimators_ if hasattr(estimator,'estimators_') else [estimator]
        model.update(kind='forest' if len(trees)>1 else 'tree',trees=[tree_data(t) for t in trees],
                     importances=estimator.feature_importances_.tolist())
    model['verification']=[{'x':[r[f] for f in FEATURES],'predicted':int(p),'day':r['day'],'a':int(r['a']),'b':int(r['b']),'map':r['map']} for r,p in zip(test,estimator.predict(matrix(test)))]
    return model


def check_history(results, event):
    if not isinstance(results,dict) or results.get('id')!=event or not isinstance(results.get('results'),list):
        raise ValueError('A fonte retornou resultados incompatíveis com o torneio.')
    if len(results['results'])>1000:
        raise ValueError('Torneio muito grande para esta consulta. Selecione uma fase específica.')
    source={'results':{'dados':results}}
    games,_=valid_maps(source)
    if len(games)<50 or len({g['day'] for g in games})<10:
        raise InsufficientHistory(f'Não há histórico suficiente para treinamento. São necessários pelo menos 50 mapas válidos em 10 dias distintos; encontrados {len(games)} mapas em {len({g["day"] for g in games})} dias.')
    if len(games)>1500:
        raise ValueError('Acervo muito grande. Selecione uma fase específica do torneio.')
    train_check,test_check,_=split_rows(build_feature_rows(games))
    if len({r['target'] for r in train_check})<2 or len({r['target'] for r in test_check})<2:
        raise InsufficientHistory("Não há histórico suficiente para treinamento e avaliação com as duas classes de resultado.")
    return games


def prepare(results, overview, event):
    check_history(results,event)
    if not isinstance(overview,dict) or overview.get('id')!=event:
        raise ValueError('A fonte retornou resumo incompatível com o torneio.')
    source={'results':{'dados':results,'url':f'https://api.thespike.gg/events/{event}/results?language=en'},
            'overview':{'dados':overview}}
    # Os agregados de agentes são opcionais e não entram no aprendizado.
    source['overview']['dados']={**overview,'agentCounts':overview.get('agentCounts',[]),'mapCounts':overview.get('mapCounts',[])}
    digest=hashlib.sha256(json.dumps(source,sort_keys=True).encode()).hexdigest()
    report,snapshot,estimator,train,test=analyze(source,digest)
    if len({r['target'] for r in train})<2 or len({r['target'] for r in test})<2:
        raise InsufficientHistory('Não há histórico suficiente para treinamento e avaliação com as duas classes de resultado.')
    model=export_model(estimator,report,train,test)
    # Não envia a grade inteira de busca para o navegador.
    for item in report['models']:
        item.pop('cv_candidates',None)
        item.pop('predictions',None)
    model.pop('verification',None)
    return {'report':report,'snapshot':snapshot,'model':model}
