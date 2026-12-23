"""Bouwt data/ibis.json: de bedrijventerreinen in Drenthe uit IBIS, gekoppeld aan de buurten van de site.

Gebruik:
  python scripts/bouw_ibis.py <ibis_bedrijventerreinen.gpkg> data/ibis.json

- ibis_bedrijventerreinen.gpkg: open data van de provincies (tabel 'merged'), via data.overheid.nl.
- cbs_drenthe_2025.json: buurten en wijken van de CBS Wijk- en Buurtkaart 2025, in de map waar je het script start.
- Een terrein hoort bij de buurten waar minstens 5% van zijn oppervlak in ligt.
Benodigd: pip install shapely
"""
import os
import sqlite3, json, math, sys
from shapely import wkb
from shapely.geometry import shape
from shapely.ops import transform, unary_union
from shapely.strtree import STRtree
from tekst import terreinnaam
GP=sys.argv[1]; OUT=sys.argv[2]
def rd2wgs(x,y):
    dX=(x-155000)*1e-5; dY=(y-463000)*1e-5
    N=(3235.65389*dY)+(-32.58297*dX**2)+(-0.2475*dY**2)+(-0.84978*dX**2*dY)+(-0.0655*dY**3)+(-0.01709*dX**2*dY**2)+(-0.00738*dX)+(0.0053*dX**4)+(-0.00039*dX**2*dY**3)+(0.00033*dX**4*dY)+(-0.00012*dX*dY)
    E=(5260.52916*dX)+(105.94684*dX*dY)+(2.45656*dX*dY**2)+(-0.81885*dX**3)+(0.05594*dX*dY**3)+(-0.05607*dX**3*dY)+(0.01199*dY)+(-0.00256*dX**3*dY**2)+(0.00128*dX*dY**4)+(0.00022*dY**2)+(-0.00022*dX**2)+(0.00026*dX**5)
    return 5.38720621+E/3600, 52.15517440+N/3600
minx,maxy,cx,K=6.11982,53.20382,0.6030964789214034,17042.608828571065
xy=lambda lon,lat:[round((lon-minx)*cx*K),round((maxy-lat)*K)]
def topath(g):
    out=[]
    for p in getattr(g,'geoms',[g]):
        out.append('M'+' L'.join(f'{a} {b}' for a,b in (xy(x,y) for x,y in p.exterior.coords))+'Z')
    return ''.join(out)
CBS=json.load(open('cbs_drenthe_2025.json'));D=json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','data','data.json')))
import re
norm=lambda w: re.sub(r"^Wijke ","Wijk ",str(w)).strip().lower()
wn={f["properties"]["wijkcode"]:f["properties"]["wijknaam"] for f in CBS["w"]}
dsB={(b[0],norm(b[1]),str(b[2]).strip().lower()):(b[1],b[2]) for b in D["buurten"]}
bkey,geoms=[],[]
for f in CBS["b"]:
    p=f["properties"];t=dsB.get((p["gemeentenaam"],norm(wn[p["wijkcode"]]),p["buurtnaam"].strip().lower()))
    bkey.append(p["gemeentenaam"]+"|"+t[0]+"|"+t[1] if t else None);geoms.append(shape(f["geometry"]).buffer(0))
tree=STRtree(geoms)
c=sqlite3.connect(GP);c.row_factory=sqlite3.Row
rows=c.execute("select * from merged where provincienaam like '%Drenthe%'").fetchall()
def geom(b):
    env=(b[3]>>1)&7;n={0:0,1:32,2:48,3:48,4:64}[env];return wkb.loads(bytes(b[8+n:]))
num=lambda v:(None if v in (None,'') else float(v))
out=[]
for r in rows:
    g=transform(lambda x,y,z=None:rd2wgs(x,y),geom(r['geom'])).buffer(0)
    gs=g.simplify(0.00008,preserve_topology=True)
    ov=[]
    for i in tree.query(g):
        a=geoms[i].intersection(g).area
        if a>0 and bkey[i]: ov.append((a,bkey[i],a/geoms[i].area))
    ov.sort(reverse=True);tot=sum(o[0] for o in ov) or 1
    cen=g.representative_point()
    gm=r['gemeentenaam'].title().replace('En ','en ').replace('De Wolden','De Wolden')
    out.append(dict(id=r['rin_nummer'],n=terreinnaam(r['plan_naam']),kern=(r['kern_naam'] or '').title(),gem=gm,
      bruto=num(r['bruto_oppervlakte']),netto=num(r['netto_oppervlakte']),uit=num(r['oppervlakte_totaal_terstond_uitgeefbaar']),
      nog=(num(r['oppervlakte_uitgeefbaar_gemeente']) or 0)+(num(r['oppervlakte_uitgeefbaar_particulier']) or 0),
      typ=r['werklocatie_type'],mc=r['maximale_milieucategorie'],pm=r['park_management'],spoor=r['spoor_ontsluiting'],water=r['water_ontsluiting'],
      start=r['start_jaar'],verouderd=r['verouderd'],
      b=[[k,round(a/tot,2),round(sh,2)] for a,k,sh in ov[:4] if a/tot>=.05],
      c=xy(cen.x,cen.y),p=topath(gs)))
json.dump(dict(jaar=2024,t=out),open(OUT,'w'),ensure_ascii=False,separators=(',',':'))
print(len(out),sum(1 for o in out if not o['b']),round(sum(len(o['p']) for o in out)/1024),'kB paths')
import collections;print(collections.Counter(o['mc'] for o in out),collections.Counter(o['pm'] for o in out),collections.Counter(o['spoor'] for o in out),collections.Counter(o['water'] for o in out),collections.Counter(o['verouderd'] for o in out))
print([ (o['n'],o['gem'],o['b'][:2]) for o in out[:5]])
