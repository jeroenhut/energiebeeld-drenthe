# -*- coding: utf-8 -*-
"""Bouwt data/energiebeeld.json: projecten energie-infrastructuur, tracé
Waterstofnetwerk Drenthe Overijssel, energieclusters en mijlpalen voor de pagina Energiebeeld.

Gebruik:  python scripts/bouw_energiebeeld.py   (na scripts/site/bouw_lagen.py osm)

Bronnen (handmatig overgenomen, zie de lijst PROJ en MIJL hieronder):
  - pMIEK 2.0 Drenthe (provincie, jan 2025) en Uitvoeringsagenda pMIEK (6 mei 2025)
  - Voorkeursalternatief Waterstofnetwerk Drenthe Overijssel (KGG/Sweco, 10 sep 2025),
    Integrale Effectenanalyse (13 feb 2025), Staatscourant 2026-37731 (ontwerp-projectbesluit)
  - NPE Actualisatie 2026 (EZK, sep 2026), Nota Ruimte (nov 2026), Concept-handreiking
    Energiebeelden (nov 2026), Plan van aanpak Energiebeeld Drenthe (concept)
Het tracé (bronnen/eigen/waterstofnetwerk-trace.json) is gedigitaliseerd uit de overzichtskaart van het
voorkeursalternatief (figuur 1): de gele (hergebruik), roze (nieuw) en blauwe lijn
(H2-leiding Emmen) zijn uit de kaart gelezen en gegeorefereerd op 7 plaatsen
(afwijking circa 0,2 km). Indicatief, niet voor gebruik op perceelniveau.
"""
import json, os

minx, maxy, cx, K = 6.11982, 53.20382, 0.6030964789214034, 17042.608828571065
def xy(lon, lat): return [round((lon - minx) * cx * K), round((maxy - lat) * K)]

def dp(pts, tol):
    if len(pts) < 3: return pts
    (x0, y0), (x1, y1) = pts[0], pts[-1]
    dx, dy = x1 - x0, y1 - y0; L = (dx * dx + dy * dy) ** .5 or 1
    d = [abs(dy * (x - x0) - dx * (y - y0)) / L for x, y in pts[1:-1]]
    i = max(range(len(d)), key=d.__getitem__)
    if d[i] > tol: return dp(pts[:i + 2], tol)[:-1] + dp(pts[i + 1:], tol)
    return [pts[0], pts[-1]]
def path(pts): return 'M' + ' L'.join(f'{x} {y}' for x, y in pts)

CLUSTER = {'A': ['Assen', 'Midden-Drenthe', 'Noordenveld', 'Tynaarlo'], 'B': ['Aa en Hunze', 'Borger-Odoorn'],
           'C': ['Coevorden', 'Emmen'], 'D': ['De Wolden', 'Hoogeveen', 'Meppel', 'Westerveld']}

# drager: e=elektriciteit, h=waterstof, w=warmte, g=groen gas
# fase: v=verkenning, p=in procedure / planuitwerking, u=in uitvoering, k=gereed (aangelegd)
# loc: ['st', naam van het station op OpenStreetMap, of van een nieuw station uit net.json] of [lon, lat] of None (geen locatie in de bron)
PROJ = [
 # pMIEK 2.0 concrete projecten (pMIEK-status)
 dict(n='Deelnet Emmen: nieuw station Emmen Noord 110/20 kV', d='e', f='v', gem='Emmen', loc=['st', 'Emmen Weerdinge'], pl='TenneT 2031–2033, Enexis 2035', wie='Enexis, TenneT', pm='pMIEK 2.0 concreet',
      t='Zoekgebied omgeving Oude Roswinkelerweg, circa 1 km rond het bestaande station Emmen Weerdinge. Nodig omdat de stations rond Emmen vollopen door industrie, Nedersaksenlijn en autonome groei; ook nodig om Emmen Weerdinge te voeden. Afhankelijk van Veenoord Boerdijk.'),
 dict(n='Deelnet Emmen: nieuw station omgeving Bargermeer 110/20 kV', d='e', f='v', gem='Emmen', loc=['st', 'Bargermeer'], pl='TenneT 2031–2033, Enexis >2035', wie='Enexis, TenneT', pm='pMIEK 2.0 concreet',
      t='Wordt ingelust in de bovengrondse verbinding naar Bargermeer en de ondergrondse naar Klazienaveen, met een nieuw tracé vanaf Veenoord Boerdijk. Raakt aan de verdubbeling N862 en de waterstofbackbone.'),
 dict(n='Studie station Zeijerveen 2 (omgeving Assen–Beilen–Eelde) 110/20 kV', d='e', f='v', gem='Assen', loc=['st', 'Zeijerveen'], pl='>2035, na netvisie 2050 en IP 2026', wie='Enexis, TenneT', pm='pMIEK 2.0 concreet',
      t='Zeijerveen wordt nu maximaal uitgebreid (capaciteit en ruimte); voor de toekomstige vraag in Noord-Drenthe is een nieuwe locatie nodig. Mogelijk gevoed vanuit Vierverlaten.'),
 dict(n='Aftakking waterstofbackbone Emmen', d='h', f='p', gem='Emmen', loc='hds', pl='2030', wie='Gasunie / Hynetwork', pm='pMIEK 2.0 concreet',
      t='Aansluiting van de industrie in Emmen (GETEC, GZI Next) op het landelijke waterstofnetwerk, via het tracé Vlieghuis – NAM Schoonebeek – Nieuw-Amsterdam – GZI Emmen en het Hydrogen Delivery Station (HDS) op Bargermeer.'),
 # waterstof
 dict(n='Hydrogen Delivery Station (HDS) Emmen', d='h', f='p', gem='Emmen', loc='hds', pl='ontwerp-projectbesluit ter inzage 30 okt – 10 dec 2026', wie='Hynetwork (KGG bevoegd gezag)', pm='',
      t='Op het bedrijfsperceel van GETEC op industrieterrein Bargermeer. Verbonden met het nieuwe tracé via de al aangelegde H2-leiding Emmen tussen GETEC en GZI.'),
 dict(n='Waterstof in Hoogeveen (verkenning) en waterstofwijk RENDO', d='h', f='v', gem='Hoogeveen', loc=[6.4767, 52.7236], pl='verkenning 2025', wie='Provincie Drenthe, Hoogeveen, RENDO', pm='pMIEK 2.0 verkenning',
      t='Behoefte aan waterstof bij industrie; waterstofwijk met op termijn elektrolysers. Vraag: welke afspraken en eventuele garantstelling zijn nodig om de financiële horde te nemen, en hoe sluit Hoogeveen aan op het landelijke net? Het tracé passeert bij Elim. Locatie indicatief (kern Hoogeveen).'),
 dict(n='Waterstof in Meppel (verkenning)', d='h', f='v', gem='Meppel', loc=[6.1944, 52.6956], pl='verkenning 2025', wie='Provincie Drenthe, Meppel', pm='pMIEK 2.0 verkenning',
      t='Welke afspraken zijn nodig tussen overheden, bedrijven en netbeheerder, en welke technische route is haalbaar? Locatie indicatief (kern Meppel).'),
 dict(n='Waterstof in Coevorden (verkenning)', d='h', f='v', gem='Coevorden', loc=[6.7410, 52.6610], pl='verkenning 2025', wie='Provincie Drenthe, Coevorden', pm='pMIEK 2.0 verkenning',
      t='De waterstofbehoefte van bedrijven in Coevorden is nog onduidelijk en wordt verkend. Het exportstation Vlieghuis (richting Duitsland) ligt vlakbij. Locatie indicatief (kern Coevorden).'),
 dict(n='Waterstofnetwerk Hollandia (Borger-Odoorn)', d='h', f='u', gem='Borger-Odoorn', loc=None, pl='in realisatie', wie='', pm='monitoringslijst Energy Board',
      t='Geen pMIEK-status omdat het al in realisatie is; wel van maatschappelijk belang en daarom op de monitoringslijst van de Energy Board. Locatie staat niet in de bronnen.'),
 dict(n='Onderzoek lokale elektrolyse', d='h', f='v', gem=None, loc=None, pl='2025', wie='Provincie Drenthe, Emmen, Hoogeveen, Gasunie, Enexis, RENDO', pm='pMIEK 2.0 verkenning',
      t='Wat kan de rol van lokale elektrolyse zijn in het Drentse energiesysteem? De Nota Ruimte plant grootschalige elektrolyse primair bij de zeehavens.'),
 # warmte en groen gas
 dict(n='Restwarmte Attero voor Assen, Beilen en Hoogeveen (verkenning)', d='w', f='v', gem='Midden-Drenthe', loc=[6.5300, 52.7930], pl='lopend', wie='Attero, gemeenten', pm='pMIEK 2.0 verkenning',
      t='Verkend wordt of de restwarmte van Attero (Wijster) de gebouwde omgeving in Assen, Beilen en Hoogeveen kan verwarmen. De provincie monitort. Locatie indicatief (omgeving Wijster).'),
 dict(n='Onderzoek regionaal warmtebedrijf', d='w', f='v', gem=None, loc=None, pl='', wie='Provincie Drenthe', pm='pMIEK 2.0 verkenning',
      t='Welke toegevoegde waarde heeft een bovengemeentelijk warmtebedrijf, wat is nodig om het te starten en welke vorm past?'),
 dict(n='Vergroten productie groen gas in Drenthe', d='g', f='v', gem=None, loc=None, pl='', wie='Provincie Drenthe', pm='pMIEK 2.0 verkenning',
      t='Waar zit de potentie en clustering van locaties, en welke factoren bepalen succes of falen? Potentie per gemeente staat op Warmtebronnen (biogas).'),
 # pMIEK 2.0 groslijst HS/MS (geen pMIEK-status: al in de investeringsplannen, 'niet beïnvloedbaar')
 dict(n='Nieuwbouw Wijster 220/110/20 kV', d='e', f='u', gem='Midden-Drenthe', loc=['st', 'Wijster (220/110 kV, 2029–2030)'], pl='2029–2030', wie='TenneT, Enexis', pm='groslijst pMIEK 2.0', t='Nieuw koppelstation; tracé Wijster – Riegmeer hoort erbij.'),
 dict(n='Station Riegmeer en tracés Wijster – Riegmeer en Riegmeer – mast 17', d='e', f='u', gem='Hoogeveen', loc=['st', 'Hoogeveen'], pl='RENDO: afname 2028, opwek 2030', wie='TenneT, RENDO', pm='groslijst pMIEK 2.0', t='Nieuw HS/MS-station van RENDO bij Hoogeveen, met de 110 kV-tracés vanaf Wijster. Op de kaart bij het station Hoogeveen; de exacte locatie staat niet in de bron.'),
 dict(n='Nieuwbouw Meppel Noord 110/20 kV', d='e', f='u', gem='Meppel', loc=['st', 'Meppel'], pl='', wie='Enexis', pm='groslijst pMIEK 2.0', t='Nieuw station aan de noordkant van Meppel. Op de kaart bij het station Meppel; de exacte locatie staat niet in de bron.'),
 dict(n='Nieuwbouw Veenoord Boerdijk 380/110/20 kV', d='e', f='u', gem='Emmen', loc=['st', 'Veenoord Boerdijk (380/110 kV, 2031–2034)'], pl='TenneT 2031–2034', wie='TenneT, Enexis', pm='groslijst pMIEK 2.0', t='Nieuw koppelstation op het 380 kV-net; nodig voor de nieuwe stations rond Emmen.'),
 dict(n='Nieuwbouw Musselkanaal 380/110/20 kV (voedt deel Zuidoost-Drenthe)', d='e', f='u', gem='Borger-Odoorn', loc=['st', 'Musselkanaal (380/110 kV, 2026)'], pl='2026', wie='TenneT, Enexis', pm='groslijst pMIEK 2.0', t='Ligt in Westerwolde (Groningen), voedt een deel van Zuidoost-Drenthe.'),
]
for s, gm in [('Zeijerveen', 'Assen'), ('Marsdijk', 'Assen'), ('Beilen', 'Midden-Drenthe'), ('Gasselte Kraanlanden', 'Aa en Hunze'), ('Coevorden', 'Coevorden'), ('Veenoord', 'Emmen'),
              ('Bargermeer', 'Emmen'), ('Emmen Weerdinge', 'Emmen'), ('Klazienaveen Zwet', 'Emmen'), ('Hoogeveen', 'Hoogeveen'), ('Meppel', 'Meppel')]:
    PROJ.append(dict(n=f'Uitbreiden station {s}', d='e', f='u', gem=gm, loc=['st', s], pl=None, wie='Enexis', pm='groslijst pMIEK 2.0', t='In de investeringsplannen 2024–2033.'))  # pl: zie uitbreiding()

LIJN = [  # tracé-onderdelen; volgorde en lengtes uit het voorkeursalternatief
 dict(k='hergebruik', n='Waterstofnetwerk Drenthe Overijssel: hergebruik aardgasleiding', d='h', f='p',
      t='Nieuwediep – Ommen via Elim: hergebruik van gasleiding A-619 (76 km, DN1200); NAM Schoonebeek – Nieuw-Amsterdam: hergebruik A-605-01 (DN200). Ontwerp-projectbesluit, MER fase 2 en uitvoeringsbesluiten ter inzage van 30 oktober tot en met 10 december 2026.'),
 dict(k='nieuw', n='Waterstofnetwerk Drenthe Overijssel: nieuwe leiding', d='h', f='p',
      t='Elim – Vlieghuis (circa 23 km, DN600, gekozen: basisalternatief), Vlieghuis – NAM Schoonebeek (circa 5 km) en Nieuw-Amsterdam – GZI Emmen (circa 8 km, DN200). Via exportstation Vlieghuis een verbinding met Duitsland: verwachte vraag 500–1.000 MW tot circa 2032, daarna tot 1,3 GW.'),
 dict(k='emmen', n='H2-leiding Emmen (GETEC – GZI Next, 3,6 km)', d='h', f='k',
      t='In 2022 door Gasunie aangelegd tussen het energieknooppunt GZI Next en GETEC Park; kan operationeel worden gemaakt. Industrie in dit gebied stoot circa 0,5 Mton CO₂ per jaar uit; met waterstof is circa 0,2 Mton per jaar te besparen (IEA).'),
]

MIJL = [  # [jaar of periode, tekst, soort: d=Drenthe, n=nationaal, h=waterstof, e=elektriciteit, 1=uit conceptstuk]
 ['30 okt – 10 dec 2026', 'Ontwerp-projectbesluit Waterstofnetwerk Drenthe Overijssel ter inzage', 'h'],
 ['1 feb 2027', 'pMIEK 3.0 vastgesteld (planning provincie: uiterlijk eind januari; daarna elke twee jaar)', 'd'],
 ['2027', 'Provinciale energiebeelden; duidelijkheid over opgave hernieuwbaar op land (NPE)', 'n'],
 ['Q2–Q3 2027', 'Brede werksessie: toetsing conceptbeeld Energiebeeld Drenthe', 'd', 1],
 ['Q4 2027', 'Eerste Energiebeeld Drenthe: basisjaar 2023, twee scenario’s voor 2050', 'd', 1],
 ['2027–2028', 'Bestuurlijke energie-afspraken Rijk en medeoverheden (tot 2040)', 'n'],
 ['2028', 'Programma Energiehoofdstructuur II; officiële start Landelijk Ondersteuningsprogramma Energietransitie (LOE)', 'n'],
 ['eind 2029', 'Waterstofnetwerk in Drenthe operationeel (planning met 90% waarschijnlijkheid, pMIEK 2.0)', 'h'],
 ['2029', 'Nieuw NPE; slimme warmtepompen en laadpalen als norm; tijdsafhankelijke transporttarieven kleinverbruik', 'n'],
 ['2029–2030', 'Koppelstation Wijster 220/110 kV', 'e'],
 ['2030', 'Landelijk 500 energiehubs en 200.000 nieuwe warmtenetaansluitingen (NPE)', 'n'],
 ['2031–2034', 'Veenoord Boerdijk 380/110 kV en deelnet Emmen (TenneT)', 'e'],
 ['2035', 'Enexis: Emmen Noord en Zeijerveen 2 (verkenning, mogelijk later)', 'e'],
]

HIER = os.path.dirname(os.path.abspath(__file__))

def lees(*pad):
    with open(os.path.join(HIER, '..', *pad), encoding='utf-8') as f: return json.load(f)

FASE = {'scheduled': 'gepland', 'approved': 'goedgekeurd', 'inProgress': 'in uitvoering'}

def uitbreiding(net, station):
    """Jaar en fase waarin een station meer capaciteit krijgt, volgens de Capaciteitskaart. Leeg als daar geen project bij staat."""
    vg = next(v for v in net['vg'].values() if v['n'] == station)
    projecten = [(jaar, FASE[fase]) for _, jaar, fase, _ in vg['pr'] if fase in FASE]
    if not projecten: return ''
    jaar, fase = max(projecten)
    return f'{jaar}, {fase}' if int(jaar) >= vg['yr']['j'][0] else f'{fase}, jaar volgens de bron {jaar}'

def main():
    net = lees('data', 'net.json')
    st = {s[0]: s[2:4] for s in lees('data', 'lagen', 'osm.json')['stations']}
    st.update({f'{naam} ({wanneer})': [x, y] for naam, wanneer, x, y, _ in net['nieuw']})
    T = lees('bronnen', 'eigen', 'waterstofnetwerk-trace.json')
    lijnen = []
    for L in LIJN:
        for seg in T[L['k']]:
            p = dp([xy(lo, la) for lo, la in seg], 25)
            lijnen.append([L['k'], path(p)])
    em = [xy(lo, la) for lo, la in T['emmen'][0]]
    hds = em[0] if em[0][1] < em[-1][1] else em[-1]  # noordwestkant van de blauwe lijn
    gc = {g: c for c, gs in CLUSTER.items() for g in gs}
    pj = []
    for p in PROJ:
        loc = p['loc']
        c = st.get(loc[1]) if isinstance(loc, list) and loc[0] == 'st' else hds if loc == 'hds' else xy(*loc) if isinstance(loc, list) else None
        if isinstance(loc, list) and loc[0] == 'st' and c is None: raise SystemExit(f'station onbekend: {loc[1]}')
        pj.append([p['n'], p['d'], p['f'], p['gem'], gc.get(p['gem']), c, uitbreiding(net, loc[1]) if p['pl'] is None else p['pl'], p['wie'], p['pm'], p['t']])
    res = dict(pj=pj, lijn=lijnen, ln={L['k']: [L['n'], L['d'], L['f'], L['t']] for L in LIJN}, cl=CLUSTER, mijl=MIJL)
    uit = os.path.join(HIER, '..', 'data', 'energiebeeld.json')
    with open(uit, 'w', encoding='utf-8') as f: json.dump(res, f, ensure_ascii=False, separators=(',', ':'))
    print(len(pj), 'projecten,', len(lijnen), 'lijnstukken in data/energiebeeld.json')

if __name__ == '__main__':
    main()
