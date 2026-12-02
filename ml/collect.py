"""KDD 1/2: coleta reprodutível, com cache e sem enumeração de IDs.

Uso: python ml/collect.py --event 3218
Lemos SOMENTE partidas listadas pelo evento. Não coletamos vetos/bans.
401/403/429 interrompem a coleta; não existe mecanismo de contorno.
"""
import argparse
import hashlib
import json
import time
from datetime import datetime, timezone
from pathlib import Path
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[1]
BASE = "https://api.thespike.gg"


def collect(event):
    cache = ROOT / "data" / "raw" / str(event)
    cache.mkdir(parents=True, exist_ok=True)
    manifest = []

    def get(path, filename):
        target = cache / filename
        if target.exists():
            record = json.loads(target.read_text())
        else:
            time.sleep(1.1)
            with urlopen(Request(BASE + path, headers={"Accept": "application/json"}), timeout=30) as response:
                record = {"url": response.url, "collectedAt": datetime.now(timezone.utc).isoformat(), "data": json.load(response)}
            target.write_text(json.dumps(record, ensure_ascii=False))
        manifest.append({"file": filename, "url": record["url"], "collectedAt": record["collectedAt"], "sha256": hashlib.sha256(target.read_bytes()).hexdigest()})
        return record["data"]

    results = get(f"/events/{event}/results?language=br", "results.json")
    overview = get(f"/events/{event}/stats/overview?language=br", "overview.json")
    if int(results.get("id", -1)) != event or not isinstance(results.get("results"), list):
        raise ValueError("Evento/resposta divergente do solicitado")
    seen = set()
    for match in results["results"]:
        match_id = match["id"]
        if match_id in seen or match.get("isFinished") != 1 or match.get("forfeitTeamId") is not None:
            continue
        seen.add(match_id)
        data = get(f"/match/{match_id}/stats?language=en", f"match-{match_id}.json")
        if not isinstance(data.get("maps"), list):
            raise ValueError(f"Formato inválido: partida {match_id}")
        print(f"{len(seen)} partidas coletadas; última {match_id}", flush=True)
    (cache / "manifest.json").write_text(json.dumps(manifest, indent=2, ensure_ascii=False))
    return overview


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--event", type=int, default=3218)
    collect(parser.parse_args().event)
