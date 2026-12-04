from http.server import BaseHTTPRequestHandler
from urllib.parse import urlparse, parse_qs
from urllib.request import Request, urlopen
from urllib.error import HTTPError, URLError
from collections import OrderedDict
from pathlib import Path
import sys
import json
import re
import time
import threading
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from ml.tournament_model import prepare, check_history, InsufficientHistory

_CACHE=OrderedDict()
_LOCK=threading.Lock()
TTL=900

def get_json(path):
    request=Request('https://api.thespike.gg/'+path,headers={'Accept':'application/json','User-Agent':'SpikePlanted/1.0'})
    with urlopen(request,timeout=12) as response:
        raw=response.read(8_000_001)
        if len(raw)>8_000_000:
            raise ValueError('Resposta muito grande. Selecione uma fase do torneio.')
        return json.loads(raw)

def process(event):
    # Lock protege tanto LRU quanto treino; outro cold start pode ter outro cache.
    if not _LOCK.acquire(blocking=False):
        return 503,{'error':'Treinamento em andamento. Tente novamente em alguns instantes.','code':'BUSY'},0
    try:
        now=time.monotonic()
        if event in _CACHE and now-_CACHE[event][0]<TTL:
            _,code,data=_CACHE[event]
            _CACHE.move_to_end(event)
            return code,data,max(1,int(TTL-(now-_CACHE[event][0])))
        try:
            results=get_json(f'events/{event}/results?language=en')
            check_history(results,event)
            time.sleep(1)
            overview=get_json(f'events/{event}/stats/overview?language=en')
            data=prepare(results,overview,event);code=200
        except InsufficientHistory as error:
            code=422;data={'error':str(error),'code':'INSUFFICIENT_HISTORY'}
        _CACHE[event]=(time.monotonic(),code,data)
        _CACHE.move_to_end(event)
        while len(_CACHE)>8:_CACHE.popitem(last=False)
        return code,data,TTL
    finally:
        _LOCK.release()

class handler(BaseHTTPRequestHandler):
    def reply(self,status,data,ttl=0):
        self.send_response(status)
        self.send_header('Content-Type','application/json; charset=utf-8')
        self.send_header('Cache-Control',f'public, s-maxage={ttl}, max-age=0' if status==200 and ttl else 'no-store')
        self.end_headers()
        self.wfile.write(json.dumps(data,ensure_ascii=False,allow_nan=False).encode())
    def do_GET(self):
        params=parse_qs(urlparse(self.path).query)
        event=params.get('event',[''])[0]
        if not re.fullmatch(r'[1-9]\d{0,7}',event):
            return self.reply(400,{'error':'Selecione um torneio específico.'})
        try:
            self.reply(*process(int(event)))
        except HTTPError as error:
            self.reply(error.code if error.code in (401,403,429) else 502,{'error':f'Coleta indisponível: a fonte respondeu HTTP {error.code}.','code':'SOURCE_ERROR'})
        except (TimeoutError,URLError):
            self.reply(502,{'error':'Não foi possível coletar os resultados do torneio. Tente mais tarde.','code':'SOURCE_ERROR'})
        except ValueError as error:
            self.reply(422,{'error':str(error),'code':'INVALID_DATA'})
        except Exception:
            self.reply(500,{'error':'Não foi possível treinar o modelo deste torneio.','code':'TRAINING_ERROR'})
    def do_POST(self):
        self.reply(405,{'error':'Método não permitido.'})
