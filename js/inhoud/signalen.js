/**
 * Wat er in één gebied opvalt, afgeleid uit de cijfers met vaste regels. Dit is de basis onder de gebiedspagina en
 * de gebiedsuitwerking. Volgorde en aantal zeggen niets over belang: het energiebeeld geeft geen prioriteiten.
 *
 * Elk punt: { groep, soort: feit | signaal | mist, thema, titel, tekst, bron }.
 */
import { nl, nlv, energie, opsom } from '../kern/basis.js';
import { json } from '../kern/data.js';
import { voedingsgebieden } from './themas.js';
import { laadOpgaven, opgavenHier, opgaveThema } from './opgaven.js';
import { laadEffecten, raakvlakken } from './effecten.js';

export const GROEPEN = [
  ['knelpunten', 'Knelpunten op het net', 'Waar vraag of opwek nu al tegen een grens aanloopt.'],
  ['opgaven', 'Opgaven', 'Waar dit gebied afwijkt van het Drentse gemiddelde.'],
  ['ontwikkelingen', 'Ontwikkelingen', 'Wat er volgens openbare plannen bij komt.'],
  ['weg', 'Waar plannen elkaar in de weg kunnen zitten', 'Berekende signalen: nieuwe woningen, bedrijven, stations, natuur en water op dezelfde plek of achter hetzelfde station.'],
  ['help', 'Waar plannen elkaar kunnen helpen', 'Berekende signalen: plannen die samen minder van het net vragen, of een bron kunnen delen.'],
  ['kansen', 'Kansen om te combineren', 'Berekende signalen: plekken waar vraag, opwek, warmte of ruimte samenvallen. Om samen na te lopen.'],
  ['blind', 'Wat we nog niet weten', 'Gegevens die ontbreken of niet openbaar zijn.'],
];
const KANS = {
  uit: ['flex', 'Overschot delen met buurten dichtbij'], ont: ['flex', 'Vraag verschuiven naar zonnige uren'], hub: ['werken', 'Bedrijventerrein als energiehub'],
  opsl: ['flex', 'Overschot opslaan'], laad: ['vervoer', 'Laadplein bij opwek in de buurt'], wbn: ['wonen', 'Nieuwbouw die rekening houdt met het net'],
  h2: ['werken', 'Bedrijventerrein dicht bij het waterstoftracé'], wko: ['warmte', 'Nieuwbouw met bodemenergie'], pv: ['opwek', 'Gepland zonnepark met vraag in de buurt'],
};
/** Wat de kaart bij elke soort kans laat zien. */
const KANSKAART = {
  uit: { kolom: 'over', lagen: ['stromen'] }, ont: { kolom: 'over' }, hub: { kolom: 'paf', lagen: ['terreinen'] }, opsl: { kolom: 'over', lagen: ['zonneparken'] }, laad: { kolom: 'rust', lagen: ['laadpunten', 'zonneparken'] },
  wbn: { kolom: 'naf', lagen: ['woningbouw'] }, h2: { lagen: ['projecten', 'terreinen'] }, wko: { lagen: ['woningbouw', 'grondwater'] }, pv: { lagen: ['zonneparken', 'terreinen'] },
};
export const ZONDER_PARKEN = ['aa-en-hunze', 'borger-odoorn', 'hoogeveen', 'midden-drenthe'];

/** Deel van de huishoudens (in %) waarvoor een status geldt. */
export function aandeelStatus(m, i, kolom, status) {
  let t = 0, som = 0;
  for (const b of m.gebieden[i].leden) { const j = m.eerste + b, h = m.waarde('hh', j) || 0; som += h; if (m.waarde(kolom, j) === status) t += h; }
  return som ? t / som * 100 : 0;
}

/**
 * Per thema één voorwaarde waaraan een buurt wel of niet voldoet. Komen er meer samen, dan is het zinvol die plek
 * in één keer te bekijken. De grenzen zijn door ons gekozen en gelden voor heel Drenthe.
 */
export const SAMENLOOP = {
  wonen: ['Minstens 10 extra woningen gepland', W => W('wbn') >= 10],
  werken: ['Uitgeefbaar bedrijventerrein', W => W('uitg') > 0],
  vervoer: ["Minstens 100 vracht- en bestelauto's die hier overnachten", W => W('rust') >= 100],
  opwek: ['Meer teruglevering dan afname op 1.500 uur per jaar of vaker', W => W('nuren') >= 1500],
  warmte: ['Warmtenet heeft de laagste nationale kosten', W => W('pbl') === 1 || W('pbl') === 2],
  net: ['Wachtrij voor extra afname', W => W('naf') >= 2],
  flex: ['Minstens 2 koppelkansen gevonden', W => W('kk') >= 2],
  ruimte: ['Ruim een derde is natuur of beschermt drinkwater', W => Math.max(W('nnn') || 0, W('n2k') || 0, W('gwb') || 0) > 33],
};
/** Buurten waar de meeste thema's samenkomen: [{ gebied, themas }], meeste eerst. */
export function samenloop(m, i, hoeveel = 12) {
  return m.gebieden[i].leden.map(b => { const g = m.buurt(b); return { gebied: g, themas: Object.keys(SAMENLOOP).filter(t => SAMENLOOP[t][1](k => m.waarde(k, g.i))) }; })
    .filter(x => x.themas.length > 1).sort((a, b) => b.themas.length - a.themas.length || a.gebied.naam.localeCompare(b.gebied.naam, 'nl')).slice(0, hoeveel);
}

/** Koppelkansen in een gebied, per soort opgeteld. */
export async function kansen(m, i) {
  const { kk } = await json('koppel'), uit = {};
  for (const b of m.gebieden[i].leden) {
    const g = m.buurt(b);
    for (const [soort, score, tekst] of kk[g.sleutel] || []) (uit[soort] ??= []).push({ soort, score, tekst, gebied: g });
  }
  return Object.entries(uit).map(([soort, l]) => ({ soort, thema: KANS[soort][0], titel: KANS[soort][1], lijst: l.sort((a, b) => b.score - a.score) })).sort((a, b) => b.lijst.length - a.lijst.length);
}

export async function signalen(m, i) {
  const g = m.gebieden[i], W = (k, j = i) => m.waarde(k, j), D = k => m.waarde(k, 0), uit = [], voeg = (groep, soort, thema, titel, tekst, bron, kaart) => uit.push({ groep, soort, thema, titel, tekst, bron, kaart }), leden = g.leden.map(b => m.eerste + b);
  const gem = m.gemeenteVan(i), namen = new Set(m.gemeenten.filter(x => m.inGebied(x, i)).map(x => m.gebieden[x].naam));
  const [net, ruimte, warmte, trends, kk, opgaven, effecten] = await Promise.all([json('lagen/net'), json('lagen/ruimte'), json('lagen/warmte'), json('trends'), kansen(m, i), laadOpgaven(m), laadEffecten(m)]), raakt = raakvlakken(effecten, m, i);

  /* ---------- knelpunten ---------- */
  const vg = voedingsgebieden(m, i).filter(v => v.deel > (i ? .02 : 0) && net.vg[v.id]).map(v => net.vg[v.id]);
  for (const [kolom, s, wat, wacht, jaar, thema] of [['naf', 'af', 'extra afname', 'waf', 'oaf', 'net'], ['nop', 'op', 'extra opwek', 'win', 'oin', 'opwek']]) {
    const deel = aandeelStatus(m, i, kolom, 3), onderzoek = aandeelStatus(m, i, kolom, 2), vol = vg.filter(v => v[s] === 3), noem = vol.length > 7 ? 5 : 7;
    if (deel >= 1) voeg('knelpunten', 'feit', thema, `Tekort aan ruimte voor ${wat}`,
      `${deel > 99 ? `Dit geldt voor heel ${g.naam}.` : `${nl(deel)}% van de huishoudens woont in een gebied met een tekort en een wachtrij.`} ${vol.length ? `Het gaat om ${opsom(vol.slice(0, noem).map(v => `${v.naam} (${nl(v[wacht])} MW in de wachtrij${v[jaar] ? `, naar verwachting opgelost in ${v[jaar]}` : ''})`))}${vol.length > noem ? `, en nog ${vol.length - noem} andere` : ''}.` : ''}`, 'capaciteitskaart', { kolom, waar: g.soort === 'buurt' || deel > 60 ? null : leden.filter(j => W(kolom, j) === 3) });
    else if (onderzoek >= 1) voeg('knelpunten', 'feit', thema, `Ruimte voor ${wat} wordt onderzocht`, `${onderzoek > 99 ? `Dit geldt voor heel ${g.naam}` : `Dit geldt voor ${nl(onderzoek)}% van de huishoudens`}; er is al een wachtrij.`, 'capaciteitskaart', { kolom });
  }
  if (W('ptl') != null && W('ptl') > W('paf') * 1.05) voeg('knelpunten', 'feit', 'opwek', 'De piek van opwek is hoger dan die van de vraag', `De hoogste teruglevering was ${nlv(W('ptl'))} MW, de hoogste afname ${nlv(W('paf'))} MW. Op zonnige dagen wordt het net hier dus zwaarder belast dan op koude avonden.`, 'netbeheerders-kwartierdata', { kolom: 'ptl' });

  /* ---------- opgaven ---------- */
  const meer = (k, f) => i && W(k) != null && D(k) && W(k) > D(k) * f;
  if (meer('gasw', 1.15)) voeg('opgaven', 'feit', 'wonen', 'Hoog gasgebruik per woning', `${nl(W('gasw'))} m³ per jaar, ${nl((W('gasw') / D('gasw') - 1) * 100)}% meer dan gemiddeld in Drenthe (${nl(D('gasw'))} m³).`, 'cbs-kerncijfers', { kolom: 'gasw' });
  if (meer('lab', 1.3)) voeg('opgaven', 'feit', 'wonen', 'Veel woningen met een slecht label', `${nl(W('lab'))}% van de gelabelde woningen heeft label E, F of G; in Drenthe is dat ${nl(D('lab'))}%.`, 'pbl-startanalyse', { kolom: 'lab' });
  if (meer('arm', 1.25)) voeg('opgaven', 'feit', 'wonen', 'Meer energiearmoede dan gemiddeld', `${nl(W('arm'), 1)}% van de huishoudens heeft een laag inkomen en een hoge energierekening of een slecht geïsoleerd huis; in Drenthe is dat ${nl(D('arm'), 1)}%.`, 'cbs-energiearmoede', { kolom: 'arm' });
  if (W('ets')) voeg('opgaven', 'feit', 'werken', 'Grote industrie die moet verduurzamen', `Installaties onder de CO₂-heffing stootten in 2025 samen ${nl(W('ets') / 1000)} kiloton CO₂ uit.`, 'nea-uitstoot', { kolom: 'ets', lagen: ['terreinen'] });
  if (W('rust') > 200 && W('rust') / D('rust') > (W('hh') || 0) / D('hh') * 1.3) voeg('opgaven', 'signaal', 'vervoer', 'Veel bedrijfsvoertuigen die hier overnachten', `Ongeveer ${nl(W('rust'))} vracht- en bestelauto's, ${nl(W('rust') / D('rust') * 100, 1)}% van Drenthe. Als ze elektrisch worden, komt de laadvraag vooral hier terecht.`, 'cbs-rustplaatsen', { kolom: 'rust' });
  const lt = pblDeel(m, i);
  if (lt.som && lt.t[2] / lt.som > .5) voeg('opgaven', 'signaal', 'warmte', 'Warmtenet op lage temperatuur vaak het goedkoopst', `Voor ${nl(lt.t[2] / lt.som * 100)}% van de woningen, als er geen klimaatneutraal gas beschikbaar is. In ${lt.dicht} van de ${lt.buurten} buurten scheelt dat minder dan 20% met de volgende optie.`, 'pbl-startanalyse', { kolom: 'pblz' });

  /* ---------- ontwikkelingen ---------- */
  if (W('wbn')) voeg('ontwikkelingen', 'feit', 'wonen', `${nl(W('wbn'))} extra woningen in plannen`, `Daarvan zitten er ${nl(W('wbh'))} in harde plannen. Dat is ${nl(W('wbn') / W('won') * 100, 1)}% van het aantal woningen nu.`, 'woningbouwkaart', { kolom: 'wbn', lagen: ['woningbouw'] });
  if (W('uitg')) voeg('ontwikkelingen', 'feit', 'werken', `${nl(W('uitg'), 1)} hectare bedrijventerrein uitgeefbaar`, `Op een totaal van ${nl(W('ter'))} hectare netto.`, 'ibis', { kolom: 'uitg', lagen: ['terreinen'] });
  if (W('resp')) voeg('ontwikkelingen', 'feit', 'opwek', `${nl(W('resp'))} GWh zon en wind in de pijplijn`, `Gerealiseerd is ${nl(W('resh'))} GWh per jaar. Projecten zonder vergunning tonen we alleen opgeteld.`, 'res-projectenlijst', { kolom: 'resp', lagen: ['molens', 'zonneparken'] });
  const inVak = m.ligtIn(i), pj = ruimte.projecten.filter(p => inVak(p[3], p[4]));
  if (pj.length) voeg('ontwikkelingen', 'feit', 'net', `${pj.length} ${pj.length === 1 ? 'energieproject' : 'energieprojecten'} uit het pMIEK`, opsom(pj.slice(0, 6).map(p => p[0].replace(/ \(verkenning\)/, ', verkenning') + (/\d/.test(p[5]) ? ` (${p[5]})` : ''))) + (pj.length > 6 ? ` en nog ${pj.length - 6}.` : '.'), 'pmiek', { kolom: 'naf', lagen: ['projecten', 'stations'] });
  // De grote opgaven: voor Drenthe in één punt, voor een gemeente of cluster per opgave, voor een wijk of buurt alleen als hij er precies ligt.
  if (!i) voeg('ontwikkelingen', 'feit', 'ruimte', `${opgaven.lijst.length} grote opgaven uit openbare plannen`, `${opsom(Object.entries(opgaven.groepen).map(([id, naam]) => `${opgaven.lijst.filter(o => o.groep === id).length} over ${naam.toLowerCase()}`))}. Bij het thema Ruimte staat per opgave wat hij voor energie betekent.`, 'ruimtelijke-opgaven', { lagen: ['opgaven'] });
  else for (const o of opgavenHier(m, i, opgaven.lijst)) if (!['wijk', 'buurt'].includes(g.soort) || o.plek.some(p => inVak(p[2], p[3]))) voeg('ontwikkelingen', 'feit', opgaveThema(o), o.naam, `${o.wat} ${o.energie} Planning: ${o.wanneer}. ${o.stand[1]}.`, 'ruimtelijke-opgaven', { lagen: ['opgaven'], opgave: o.id });
  const bv = trends.bevolking.w[g.id];
  if (bv) { const [a, z] = [bv[0], bv.at(-1)]; voeg('ontwikkelingen', 'feit', 'wonen', z < a ? 'Bevolking krimpt volgens de prognose' : 'Bevolking groeit volgens de prognose', `Van ${nl(a, 1)} duizend inwoners in 2023 naar ${nl(z, 1)} duizend in 2050.`, 'cbs-prognose'); }

  /* ---------- waar plannen elkaar raken ---------- */
  for (const x of raakt) voeg(x.kant, 'signaal', x.themas[0], x.titel, x.tekst, x.bron);

  /* ---------- kansen ---------- */
  if (W('deel') > 100) voeg('kansen', 'signaal', 'flex', 'Overschot dat een buurt verderop kan gebruiken', `Volgens onze berekening ${energie(W('deel'))} per jaar, op hetzelfde moment en binnen 6 kilometer.`, 'eigen-koppelkansen', { kolom: 'deel', lagen: ['stromen'] });
  for (const k of kk.filter(k => !(k.soort === 'uit' && W('deel') > 100) && !(k.soort === 'h2' && raakt.some(x => x.id === 'h2')))) {
    const plekken = [...new Set(k.lijst.map(x => x.gebied.naam))];
    voeg('kansen', 'signaal', k.thema, k.titel, g.soort === 'buurt' ? k.lijst[0].tekst : `${plekken.length === 1 ? 'Eén plek' : `${plekken.length} plekken`}: ${opsom(plekken.slice(0, 4))}${plekken.length > 4 ? ' en andere' : ''}.`, 'eigen-koppelkansen', { ...KANSKAART[k.soort], waar: [...new Set(k.lijst.map(x => x.gebied.i))] });
  }
  const rwzi = warmte.rwzi.filter(x => inVak(x[0], x[1]));
  if (rwzi.length) voeg('kansen', 'signaal', 'warmte', 'Warmte uit gezuiverd rioolwater', `${opsom(rwzi.map(x => `${x[2]} (theoretisch ${nl(x[5] / 1000)} TJ per jaar)`))}.`, 'rvo-aquathermie', { kolom: 'pblz', lagen: ['warmtebronnen', 'warmtenetten'] });

  /* ---------- blinde vlekken ---------- */
  if (W('dek') != null && W('dek') < 95) voeg('blind', 'mist', 'net', 'Niet alle buurten zijn gemeten', `Voor ${nl(100 - W('dek'))}% van de huishoudens zijn de meetgegevens afgeschermd of niet geleverd.`, 'netbeheerders-kwartierdata', { kolom: 'af', waar: leden.filter(j => W('af', j) == null) });
  const zp = ZONDER_PARKEN.filter(id => m.inGebied(m.nr.get(id), i) || m.nr.get(id) === gem);
  if (zp.length) voeg('blind', 'mist', 'opwek', 'Grote parken ontbreken in de meetdata per buurt', `In ${opsom(zp.map(id => m.vind(id).naam))} levert het totaal van grote aansluitingen veel meer terug dan de buurten samen.`, 'netbeheerders-kwartierdata', { kolom: 'tl', lagen: ['zonneparken', 'molens'] });
  const tak = trends.takken, v = tak.elek[m.gebieden[gem ?? 0].id];
  if (gem != null && v?.at(-1) > .5) voeg('blind', 'mist', 'werken', 'Bedrijven die het CBS niet uitsplitst', `Van ${nl(v.at(-1), 1)} GWh stroom in ${m.gebieden[gem].naam} is niet bekend welke branche die gebruikt.`, 'cbs-bedrijven-energie');
  if (gem != null && !m.waarde('wbn', gem)) voeg('blind', 'mist', 'wonen', 'Woningbouwplannen ontbreken in de landelijke bron', `${m.gebieden[gem].naam} staat niet in de Nationale Woningbouwkaart. De gemeente heeft zelf een lijst met 34 projecten en 929 woningen, zonder namen of plekken. Die staat bij de opgaven en telt mee in de grafiek met alle plannen, niet in de andere cijfers.`, 'ruimtelijke-opgaven');
  voeg('blind', 'mist', 'werken', 'Plannen en restwarmte van bedrijven', 'Welke bedrijven willen elektrificeren en waar restwarmte vrijkomt, staat niet in openbare bronnen.', null);
  voeg('blind', 'mist', 'net', 'Belasting per station en kabel', 'De netbeheerder weet dit wel. Voor de gebiedsuitwerking is een concrete vraag nodig.', null);
  voeg('blind', 'mist', 'ruimte', 'Omgevingsplannen en landschap', 'De visies van provincie en gemeenten zijn samengevat, maar de omgevingsplannen zelf, met wat er per perceel mag, zitten er niet in. Van landschap en erfgoed staan alleen de gebieden met een openbare grens op de kaart.', null);
  return uit;
}

/** Woningen per warmteoptie zonder klimaatneutraal gas, en in hoeveel buurten de opties dicht bij elkaar liggen. */
function pblDeel(m, i) {
  const t = [0, 0, 0, 0]; let buurten = 0, dicht = 0;
  for (const b of m.gebieden[i].leden) { const j = m.eerste + b, v = m.waarde('pblz', j); if (v == null) continue; t[v] += m.waarde('won', j) || 0; buurten++; if ((m.waarde('pbld', j) ?? 99) < 20) dicht++; }
  return { t, som: t.reduce((a, b) => a + b, 0), buurten, dicht };
}
