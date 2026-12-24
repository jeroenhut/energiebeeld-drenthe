"""Wat er lokaal al bekend is over de schuifjes van het ETM: per schuifje een waarde en een zin, uit de bronnen van deze site.

De handreiking energiebeelden vraagt per schuifje: houd je de aanname van het landelijke scenario, en zo niet, welke waarde
en welke onderbouwing? Dit bestand geeft de eerste aanzet voor Drenthe. Een schuifje zonder regel hier heeft op de site geen lokale bron.
"""
import csv
import gzip

from gemeen import BRON, getal, lees, tabel

PJ_PER_GWH = .0036


def nl(x, d=0):
    return f"{x:,.{d}f}".replace(",", "_").replace(".", ",").replace("_", ".")


def lokaal():
    geb = lees("data/gebied.json")
    drenthe = {k: v[0] for k, v in geb["w"].items()}
    buurten = range(geb["eerste"], len(geb["gebieden"]))
    uit = {}

    def zet(ids, bron, tekst, **w):
        """w: waarde per jaar in de eenheid van het schuifje (nu, km40, km50); weglaten als het geen getal is dat je kunt invullen."""
        for i in [ids] if isinstance(ids, str) else ids:
            uit[i] = {"bron": bron, "t": tekst, **({"w": {k: round(v, 4) for k, v in w.items()}} if w else {})}

    # wonen
    prognose = {r["Perioden"]: getal(r["TotaleBevolking_1"]) for r in tabel("cbs/prognose-bevolking-provincies-2023-2050.csv") if r["RegioIndeling2021"].startswith("Drenthe")}
    kern = {r["Perioden"]: r for r in tabel("cbs/kerncijfers-provincies.csv") if r["RegioS"].startswith("Drenthe")}
    jaar = max(kern)
    nu = getal(kern[jaar]["TotaleBevolking_1"])
    zet("households_number_of_inhabitants", "cbs-provincies-prognose",
        f"In {jaar} wonen er {nl(nu)} mensen in Drenthe. De laatste prognose van CBS en PBL (2023) komt in 2050 uit op {nl(prognose['2050'] * 1000)}. "
        f"Voor {jaar} zat die prognose er {nl(nu - prognose[jaar] * 1000)} onder.", nu=nu / 1e6, km40=prognose["2040"] / 1000, km50=prognose["2050"] / 1000)
    plannen = lees("data/woningbouw.json")["t"]
    netto, hard = sum(p["netto"] for p in plannen), sum(p["netto"] for p in plannen if p["hz"] == "Hard")
    zet("households_number_of_residences_new", "woningbouwkaart",
        f"De Nationale Woningbouwkaart telt plannen voor {nl(netto)} woningen, waarvan {nl(hard)} in harde plannen. Die lopen tot ongeveer 2040. "
        f"Plannen voor de jaren daarna zijn er nog niet, dus voor 2050 staat hier hetzelfde aantal.", km40=netto, km50=netto)
    zet(["households_insulation_before_1945", "households_insulation_1945_1964", "households_insulation_1965_1984", "households_insulation_1985_2004"], "pbl-startanalyse",
        f"Het scenario rekent niet met extra isolatie van bestaande woningen. {nl(drenthe['oud'])}% van de Drentse woningen is van voor 1976 en {nl(drenthe['lab'])}% van de woningen met een label heeft E, F of G.")

    # warmte: aandeel woningen in buurten waar een optie de laagste nationale kosten heeft
    def aandeel(kolom):
        t = [0, 0, 0, 0]
        for b in buurten:
            v, n = geb["w"][kolom][b], geb["w"]["won"][b] or 0
            if v is not None:
                t[v] += n
        return [100 * x / sum(t) for x in t]
    met, zonder = aandeel("pbl"), aandeel("pblz")
    zet("households_heater_district_heating_mt_steam_hot_water_share", "pbl-startanalyse",
        f"In de Startanalyse 2026 is een warmtenet op middentemperatuur de goedkoopste optie voor buurten met {nl(met[1])}% van de woningen, en {nl(zonder[1])}% als er geen klimaatneutraal gas komt.", km50=round(met[1], 1))
    zet("households_heater_district_heating_lt_steam_hot_water_share", "pbl-startanalyse",
        f"Een warmtenet op lage temperatuur is in de Startanalyse 2026 de goedkoopste optie voor buurten met {nl(met[2])}% van de woningen, en {nl(zonder[2])}% als er geen klimaatneutraal gas komt.", km50=round(met[2], 1))
    zet(["households_heater_heatpump_air_water_electricity_share", "households_heater_heatpump_ground_water_electricity_share"], "pbl-startanalyse",
        f"Volledig elektrisch is in de Startanalyse 2026 de goedkoopste optie voor buurten met {nl(met[0])}% van de woningen, en {nl(zonder[0])}% als er geen klimaatneutraal gas komt.")
    zet("households_heater_hybrid_heatpump_air_water_electricity_share", "pbl-startanalyse",
        f"Hybride met klimaatneutraal gas is in de Startanalyse 2026 de goedkoopste optie voor buurten met {nl(met[3])}% van de woningen.", km50=round(met[3], 1))
    zet("households_heater_combined_network_gas_share", "cbs-hoofdverwarming", f"In 2025 had {nl(drenthe['cv'])}% van de woningen een eigen cv-ketel.", nu=drenthe["cv"])
    rwzi = lees("bronnen/rvo/aquathermie-rwzi.geojson")["features"]
    zet("capacity_of_energy_heat_heatpump_waste_water_water_ts_mt_electricity", "rvo-aquathermie", f"In en om Drenthe staan {len(rwzi)} rioolwaterzuiveringen op de kaart waar warmte uit het gezuiverde water te halen is.")

    # werken
    tak = {r["BedrijfstakkenBranchesSBI2008"][:2].strip(): getal(r["GeleverdeElektriciteit_2"]) for r in tabel("cbs/levering-bedrijven-provincies-2019-2025.csv")
           if r["RegioS"].startswith("Drenthe") and r["Perioden"] == "2025"}
    etm = {r["cijfer"]: r for r in tabel("etm/kerncijfers.csv") if r["groep"] == "stroomvraag"}
    ict = {s: getal(etm["industry_final_demand_ict"][f"PV22-{s}"]) / PJ_PER_GWH for s in ("nu", "km40", "km50")}
    zet("industry_useful_demand_for_other_ict", "cbs-provincies-bedrijven",
        f"Het scenario neemt de landelijke groei over: van {nl(ict['nu'])} naar {nl(ict['km50'])} GWh per jaar in 2050. De hele Drentse branche informatie en communicatie kreeg in 2025 {nl(tak['J'] / 1000)} GWh geleverd.")
    zet("buildings_number_of_buildings_new", "ibis", f"Op de Drentse bedrijventerreinen is {nl(drenthe['uitg'])} hectare direct uitgeefbaar.")

    # opwek
    etm_w = {r[0]: r for r in csv.reader(gzip.open(BRON / "etm" / "schuifjes.csv.gz", "rt", encoding="utf-8"))}
    kol = {j: etm_w["schuifje"].index(f"PV22-{j}") for j in ("km40", "km50")}
    zonder, met_accu = "capacity_of_energy_power_wind_turbine_inland", "capacity_of_energy_battery_wind_turbine_inland"
    deel = {j: float(etm_w[zonder][k]) / (float(etm_w[zonder][k]) + float(etm_w[met_accu][k])) for j, k in kol.items()}
    molens = f"Er staan nu {nl(drenthe['windn'])} windmolens met samen {nl(drenthe['wind'])} MW. "
    zet(zonder, "rivm-windturbines", molens + "Voor 2040 en 2050 staat hier wat je krijgt als dat vermogen gelijk blijft, met evenveel molens met een batterij als in het scenario.",
        nu=drenthe["wind"], **{j: round(drenthe["wind"] * d) for j, d in deel.items()})
    zet(met_accu, "rivm-windturbines", molens + "Voor 2040 en 2050 staat hier het deel met een eigen batterij als dat vermogen gelijk blijft.",
        **{j: round(drenthe["wind"] * (1 - d)) for j, d in deel.items()})
    reeks = lees("data/trends.json")["reeksen"]
    zon = {k: reeks[k]["w"]["drenthe"] for k in ("zonk", "zond", "zonv")}
    groei = {k: (v[-1] - v[-4]) / 3 for k, v in zon.items()}
    zet("capacity_of_households_solar_pv_solar_radiation", "cbs-zonnestroom",
        f"Eind 2025 lag er {nl(zon['zonk'][-1])} MWp op kleine daken, vooral van woningen. De laatste drie jaar kwam er gemiddeld {nl(groei['zonk'])} MWp per jaar bij.", nu=zon["zonk"][-1])
    zet("capacity_of_buildings_solar_pv_solar_radiation", "cbs-zonnestroom",
        f"Eind 2025 lag er {nl(zon['zond'][-1])} MWp op grote daken. De startwaarde in het ETM is hoger omdat zonneparken er ook in zijn geteld.", nu=zon["zond"][-1])
    pijplijn = lees("data/opwek.json")["ts"][-1][1]["p"]["z"]
    zet("capacity_of_energy_power_solar_pv_solar_radiation", "cbs-zonnestroom",
        f"Eind 2025 stond er {nl(zon['zonv'][-1])} MWp op veld. In de RES zijn zonneparken voor nog {nl(pijplijn)} GWh per jaar in voorbereiding.", nu=zon["zonv"][-1])

    # vervoer
    zet(["transport_car_using_electricity_public_charging_share", "transport_car_using_electricity_fast_charging_share"], "ndw-laadpunten",
        f"Er zijn nu {nl(drenthe['laad'])} openbare laadpunten en {nl(drenthe['snel'])} locaties met een snellader.")

    # net
    piek = {r["cijfer"]: r for r in tabel("etm/kerncijfers.csv") if r["groep"] == "net"}["hv_net_piek"]
    zet("electricity_interconnector_1_capacity", "etm",
        f"De hoogste piek op het Drentse hoogspanningsnet is in 2050 {nl(getal(piek['PV22-km50']))} MW. Met deze waarde is er in het model nooit een grens aan in- en uitvoer, terwijl het net nu op veel plekken vol zit.")
    return uit
