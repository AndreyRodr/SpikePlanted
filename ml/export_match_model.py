"""Exporta o KNN já selecionado pelo experimento para inferência no navegador.
Não refaz seleção de parâmetros nem incorpora mapas de teste ao treino.
"""
import json
from pathlib import Path
import numpy as np
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.neighbors import KNeighborsClassifier
from train import valid_maps, build_features, temporal_split, FEATURES

ROOT=Path(__file__).resolve().parents[1]
def export():
    import hashlib
    source_path=ROOT/'data/source.json'
    report=json.loads((ROOT/'data/processed/experiment.json').read_text())
    if hashlib.sha256(source_path.read_bytes()).hexdigest()!=report['source_sha256']:
        raise ValueError('Snapshot diferente do experimento; execute train.py primeiro.')
    if report['selected_model']!='KNN':
        raise ValueError('Este exportador exige que o modelo selecionado seja KNN.')
    games,_=valid_maps(json.loads(source_path.read_text()))
    frame=build_features(games)
    train,test,_=temporal_split(frame)
    selected=next(m for m in report['models'] if m['selected'])
    params={k.removeprefix('kneighborsclassifier__'):v for k,v in selected['params'].items()}
    model=make_pipeline(StandardScaler(),KNeighborsClassifier(**params)).fit(train[FEATURES],train.target)
    predicted=model.predict(test[FEATURES])
    if predicted.tolist()!=[p['predicted'] for p in selected['predictions']]:
        raise ValueError('Inferência difere do experimento publicado.')
    scale=model[0]
    artifact={'schemaVersion':1,'eventId':report['event_id'],'sourceHash':report['source_sha256'],
              'name':'KNN','features':FEATURES,'params':params,'trainEnd':report['train_period'][1],
              'testAccuracy':selected['test']['accuracy'],'testCount':len(test),
              'mean':scale.mean_.tolist(),'scale':scale.scale_.tolist(),
              'samples':[{'x':x.tolist(),'target':int(r.target),'date':r.day,'map':r['map'],'teamA':r.team_a,'teamB':r.team_b,'matchId':int(r.match_id)} for (_,r),x in zip(train.iterrows(),scale.transform(train[FEATURES]))],
              'verification':[{'x':r[FEATURES].tolist(),'predicted':int(p),'day':r.day,'a':int(r.a),'b':int(r.b),'map':r['map']} for (_,r),p in zip(test.iterrows(),predicted)]}
    (ROOT/'data/processed/match-model.json').write_text(json.dumps(artifact,ensure_ascii=False,indent=2,allow_nan=False)+'\n')
    print(f'Exportado KNN: {len(train)} mapas de treino; {len(test)} previsões conferidas.')
if __name__=='__main__':export()
