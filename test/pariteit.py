# Draait de Python-originelen op test/gevallen.json en print het resultaat als JSON.
# Gebruik: py -3 test/pariteit.py "<map met loonfiche_naar_tekst.py>"
import json, sys
from pathlib import Path

sys.path.insert(0, sys.argv[1])
import loonfiche_naar_tekst as L

g = json.loads((Path(__file__).parent / "gevallen.json").read_text(encoding="utf-8"))
L.NAMEN = sorted(g["namen"], key=len, reverse=True)
L.LAB = L.Labels()


def woorden(regel, y):
    uit, x = [], 0
    for t in regel.split(" "):
        uit.append({"t": t, "c": g["conf"].get(t, 95), "x": x, "y": y, "b": len(t) * 10, "h": 20})
        x += len(t) * 10 + 10
    return uit


alle = [w for i, r in enumerate(g["regels"]) for w in woorden(r, i * 40)]
L.bepaal_notatie(alle)
regels = L.bouw_regels(alle)
L.anonimiseer_regels(regels)
print(json.dumps({"tekst": [L.regel_naar_tekst(r) for r in regels], "lab": L.LAB.samenvatting()}, ensure_ascii=False))
