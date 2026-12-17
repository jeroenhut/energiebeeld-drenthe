# Bouwt data/data.json en data/geo.json
# Draaien met:  py bouw_website_data.py   (na wijkanalyse.py en risico.py; benodigd: pip install pandas shapely)
import json, math, re, pandas as pd
from pathlib import Path
from shapely.geometry import shape
from shapely.ops import unary_union

U = Path("wijkanalyse_drenthe"); OUT = Path(__file__).resolve().parent.parent / "data"; OUT.mkdir(parents=True, exist_ok=True)
S=pd.read_csv(U/'gebieden_samenvatting.csv'); M=pd.read_csv(U/'gebieden_maand.csv'); P=pd.read_csv(U/'gebieden_dagprofiel.csv')
H=pd.read_csv(U/'gebieden_maand_uur_netto.csv'); D=pd.read_csv(U/'gebieden_duurkromme.csv'); B=pd.read_csv(U/'buurten_samenvatting.csv'); R=pd.read_csv(U/'piekverhouding.csv')
cbs=json.load(open('cbs_drenthe_2025.json', encoding='utf-8'))
r_=lambda v,n=2: None if pd.isna(v) else round(float(v),n)
key=['niveau','gemeente','wijk']; maanden=sorted(M.maand.unique()); morder=[int(x[5:]) for x in maanden]
Mg={k:g for k,g in M.groupby(key)}; Pg={k:g for k,g in P.groupby(key)}; Hg={k:g for k,g in H.groupby(key)}; Dg={k:g for k,g in D.groupby(key)}; Rg={tuple(x[k] for k in key):x for _,x in R.iterrows()}
areas=[]
for _,row in S.iterrows():
  k=tuple(row[x] for x in key); s={c:(None if pd.isna(row[c]) else (row[c].item() if hasattr(row[c],'item') else row[c])) for c in S.columns[3:]}
  m=Mg[k].set_index('maand').reindex(maanden); p={}
  for se,g in Pg[k].groupby('seizoen'):
    g=g.set_index('uur').reindex(range(24)); p[se]=[[r_(a),r_(b),r_(n)] for a,b,n in zip(g.afname_MW,g.invoeding_MW,g.netto_MW)]
  h=Hg[k].pivot(index='maand',columns='uur',values='netto_MW').reindex(index=morder,columns=range(24)); d=Dg[k].sort_values('pct_van_tijd'); x=Rg[k]
  rr=dict(typ=x.gebiedstype,hh=int(x.huishoudens),kwa=r_(x.kW_per_hh_piek_afname),kwi=r_(x.kW_per_hh_piek_invoeding),kwh=r_(x.kWh_per_hh_afname,0),omk=r_(x.omkeerfactor),
    afa=r_(x.afvlak_afname_MW),afap=r_(x.afvlak_afname_pct,0),afi=r_(x.afvlak_invoeding_MW),afip=r_(x.afvlak_invoeding_pct,0),score=r_(x.piekverschil_score,0),klasse=None if pd.isna(x.maatgevende_piek) else {'teruglevering maatgevend':'terug','afname maatgevend':'afname','pieken vergelijkbaar':'gelijk'}[x.maatgevende_piek],hoofd=None if pd.isna(x.richting) else ('teruglevering' if x.richting.startswith('overschot') else 'afname'),
    rang=None if pd.isna(x.rang) else int(x.rang),dek=r_(x.datadekking_pct,0),ob=r_(x.piekverschil,3),ntk=r_(x.kW_per_hh_max_netto_teruglevering),nak=r_(x.kW_per_hh_max_netto_afname),
    mnt=r_(x.max_netto_teruglevering_MW),mna=r_(x.max_netto_afname_MW))
  areas.append(dict(n=k[0],g=k[1],w=k[2],s=s,r=rr,m=[[r_(a,0),r_(b,0)] for a,b in zip(m.afname_MWh,m.invoeding_MWh)],p=p,
    h=[[r_(v) for v in rv] for rv in h.values.tolist()],d=[[r_(a),r_(b),r_(n)] for a,b,n in zip(d.afname_MW,d.invoeding_MW,d.netto_MW)]))
bu=[[x.gemeente,x.wijk,x.buurt,r_(x.afname_MWh,1),r_(x.invoeding_MWh,1),r_(x.teruglevering_pct,1),r_(x.piek_afname_MW,3),r_(x.piek_invoeding_MW,3),x.data_status,
     None if pd.isna(x.huishoudens) else int(x.huishoudens),r_(x.kW_per_hh_piek_afname),r_(x.kW_per_hh_piek_invoeding)] for x in B.itertuples()]
json.dump(dict(maanden=maanden,areas=areas,buurten=bu),open(OUT/'data.json','w'),separators=(',',':'),allow_nan=False)

norm=lambda w: re.sub(r'^Wijke ','Wijk ',str(w)).strip().lower()
wn={f['properties']['wijkcode']:f['properties']['wijknaam'] for f in cbs['w']}
dsW={(g,norm(w)):w for g,w in S[S.niveau=='wijk'][['gemeente','wijk']].values}
dsB={(x.gemeente,norm(x.wijk),str(x.buurt).strip().lower()):(x.wijk,x.buurt) for x in B.itertuples()}
allg=unary_union([shape(f['geometry']) for f in cbs['g']]); minx,miny,maxx,maxy=allg.bounds
cx=math.cos(math.radians((miny+maxy)/2)); W_=10000; k=W_/((maxx-minx)*cx); H_=round((maxy-miny)*k)
def path(g):
  out=[]
  for poly in ([g['coordinates']] if g['type']=='Polygon' else g['coordinates']):
    for ring in poly:
      q=[]
      for x,y in ring[:-1]:
        p=(round((x-minx)*cx*k),round((maxy-y)*k))
        if not q or p!=q[-1]: q.append(p)
      if len(q)<3: continue
      out.append('M%d %d'%q[0]+'l'+' '.join('%d %d'%(b[0]-a[0],b[1]-a[1]) for a,b in zip(q,q[1:]))+'z')
  return ''.join(out)
def cen(g):
  c=shape(g).representative_point(); return [round((c.x-minx)*cx*k),round((maxy-c.y)*k)]
G={'w':W_,'h':H_,'g':{},'w_':{},'b':{},'c':{}}
for f in cbs['g']:
  n=f['properties']['gemeentenaam']; G['g'][n]=path(f['geometry']); G['c'][n+'|Hele gemeente']=cen(f['geometry'])
for f in cbs['w']:
  p=f['properties']; w=dsW.get((p['gemeentenaam'],norm(p['wijknaam'])))
  if w: G['w_'][p['gemeentenaam']+'|'+w]=path(f['geometry']); G['c'][p['gemeentenaam']+'|'+w]=cen(f['geometry'])
for f in cbs['b']:
  p=f['properties']; t=dsB.get((p['gemeentenaam'],norm(wn[p['wijkcode']]),p['buurtnaam'].strip().lower()))
  kk=p['gemeentenaam']+'|'+t[0]+'|'+t[1] if t else p['gemeentenaam']+'|'+wn[p['wijkcode']]+'|'+p['buurtnaam']+'|x'
  G['b'][kk]=path(f['geometry'])
json.dump(G,open(OUT/'geo.json','w'),separators=(',',':'))
print('Klaar:', OUT/'data.json', OUT/'geo.json')
