import json
import unittest
import subprocess
import importlib.util
from pathlib import Path
from unittest.mock import patch
from ml.tournament_model import prepare, export_model, InsufficientHistory
from ml.train import valid_maps,build_features,temporal_split,FEATURES
from sklearn.tree import DecisionTreeClassifier
from sklearn.ensemble import RandomForestClassifier
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.neighbors import KNeighborsClassifier
ROOT=Path(__file__).resolve().parents[1]
class TournamentTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.source=json.loads((ROOT/'data/source.json').read_text())
    def test_reject_small_history_and_wrong_event(self):
        results={**self.source['results']['dados'],'results':[]}
        with self.assertRaisesRegex(InsufficientHistory,'Não há histórico suficiente'):
            prepare(results,self.source['overview']['dados'],3218)
        with self.assertRaises(ValueError):prepare(results,self.source['overview']['dados'],1234)
    def test_all_exported_models_match_python(self):
        games,_=valid_maps(self.source);train,test,_=temporal_split(build_features(games))
        for name,est in [('Árvore de Decisão',DecisionTreeClassifier(max_depth=3,random_state=123)),('Random Forest',RandomForestClassifier(n_estimators=10,max_depth=3,random_state=123)),('KNN',make_pipeline(StandardScaler(),KNeighborsClassifier(n_neighbors=3,weights='distance')))]:
            est.fit(train[FEATURES],train.target)
            report={'event_id':3218,'source_sha256':'test','selected_model':name,'train_period':['',train.day.max()],'models':[{'selected':True,'test':{'accuracy':0.5}}]}
            model=export_model(est,report,train,test)
            js="import {infer} from './src/match-model.js';let s='';for await(const c of process.stdin)s+=c;const m=JSON.parse(s);console.log(JSON.stringify(m.verification.map(r=>infer(m,r.x).target)));"
            out=subprocess.check_output(['node','--input-type=module','-e',js],input=json.dumps(model).encode(),cwd=ROOT)
            self.assertEqual(json.loads(out),[r['predicted'] for r in model['verification']],name)
    def test_cache_avoids_retraining_and_expires(self):
        spec=importlib.util.spec_from_file_location('tournament_api',ROOT/'api/tournament-model.py');api=importlib.util.module_from_spec(spec);spec.loader.exec_module(api)
        with patch.object(api,'check_history'),patch.object(api,'get_json',return_value={}) as get,patch.object(api,'prepare',return_value={'model':'test'}) as train,patch.object(api.time,'sleep'):
            self.assertEqual(api.process(1)[0],200);self.assertEqual(api.process(1)[0],200)
            self.assertEqual(train.call_count,1);self.assertEqual(get.call_count,2)
            api._CACHE[1]=(0,200,{})
            api.process(1);self.assertEqual(train.call_count,2)
    def test_insufficient_is_cached_without_fallback(self):
        spec=importlib.util.spec_from_file_location('tournament_api2',ROOT/'api/tournament-model.py');api=importlib.util.module_from_spec(spec);spec.loader.exec_module(api)
        with patch.object(api,'check_history'),patch.object(api,'get_json',return_value={}),patch.object(api,'prepare',side_effect=InsufficientHistory('Não há histórico suficiente')) as train,patch.object(api.time,'sleep'):
            code,data,_=api.process(2);self.assertEqual(code,422);self.assertEqual(data['code'],'INSUFFICIENT_HISTORY');self.assertNotIn('model',data)
            api.process(2);self.assertEqual(train.call_count,1)

class RuntimeSizeRegressionTests(unittest.TestCase):
    def test_runtime_works_without_pandas_and_preserves_published_metrics(self):
        # Bloqueia pandas no subprocesso: detecta importações acidentais no caminho web.
        code='''
import importlib.abc,sys,json
class NoPandas(importlib.abc.MetaPathFinder):
 def find_spec(self,fullname,path=None,target=None):
  if fullname=='pandas' or fullname.startswith('pandas.'):
   raise ImportError('pandas não faz parte da função web')
sys.meta_path.insert(0,NoPandas())
from ml.tournament_model import prepare
source=json.load(open('data/source.json'))
report=prepare(source['results']['dados'],source['overview']['dados'],3218)['report']
reference=json.load(open('data/processed/experiment.json'))
assert report['selected_model']==reference['selected_model']
assert report['train_rows']==reference['train_rows'] and report['test_rows']==reference['test_rows']
for actual,expected in zip(report['models'],reference['models']):
 assert actual['name']==expected['name']
 assert actual['params']==expected['params']
 assert actual['test']==expected['test']
 if 'cv_f1_macro' in actual:assert abs(actual['cv_f1_macro']-expected['cv_f1_macro'])<1e-12
assert 'pandas' not in sys.modules
'''
        import sys
        subprocess.run([sys.executable,'-c',code],cwd=ROOT,check=True,capture_output=True)
