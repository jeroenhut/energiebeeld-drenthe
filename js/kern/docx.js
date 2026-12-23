/**
 * Schrijft een Word-bestand (.docx) in de browser: koppen, alinea's, opsommingen, tabellen en een afbeelding.
 *
 * const w = new Word('Titel'); w.kop(1, 'Kop'); w.alinea(['gewoon ', { t: 'vet', vet: true }]); await w.bestand() geeft een Blob.
 */
const INKT = '21142A', GRIJS = '574A61', MERK = '40104C', LIJN = 'D8D1DE';
const x = s => String(s ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u00ad]/g, '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
const KOP = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const BREED = 9638;                       // tekstbreedte op A4 met marges van 2 cm, in twintigste punten

/** Tekst met opmaak: een string, of { t, vet, cursief, grijs, klein, link }. link is een nummer uit de lijst met koppelingen. */
const loop = r => {
  const o = typeof r === 'object' && r ? r : { t: r };
  const e = `${o.vet ? '<w:b/>' : ''}${o.cursief ? '<w:i/>' : ''}${o.link ? `<w:color w:val="${MERK}"/>` : o.grijs ? `<w:color w:val="${GRIJS}"/>` : ''}${o.klein ? '<w:sz w:val="18"/>' : ''}${o.link ? '<w:u w:val="single"/>' : ''}`;
  const tekst = `<w:r>${e ? `<w:rPr>${e}</w:rPr>` : ''}<w:t xml:space="preserve">${x(o.t)}</w:t></w:r>`;
  return o.link ? `<w:hyperlink r:id="link${o.link}">${tekst}</w:hyperlink>` : tekst;
};
const lopen = r => (Array.isArray(r) ? r : [r]).map(loop).join('');
const alinea = (r, stijl, extra = '') => `<w:p><w:pPr>${stijl ? `<w:pStyle w:val="${stijl}"/>` : ''}${extra}</w:pPr>${lopen(r)}</w:p>`;

export class Word {
  constructor(titel, voet = '') { this.titel = titel; this.voet = voet; this.delen = []; this.beelden = []; this.links = []; }
  /** Een stuk tekst dat naar een webadres verwijst, om in een alinea of tabel te gebruiken. */
  link(t, adres) { const i = this.links.indexOf(adres); return { t, link: i < 0 ? this.links.push(adres) : i + 1 }; }
  titelblad(titel, onder) { this.delen.push(alinea(titel, 'Title'), alinea(onder, 'Subtitle')); }
  kop(niveau, tekst) { this.delen.push(alinea(tekst, `Heading${niveau}`)); }
  alinea(r) { this.delen.push(alinea(r)); }
  punt(r) { this.delen.push(alinea(r, 'ListBullet')); }
  /** Lege regels om op te schrijven, met een lijn eronder. */
  ruimte(n = 2) { for (let i = 0; i < n; i++) this.delen.push(alinea('', null, `<w:pBdr><w:bottom w:val="single" w:sz="4" w:space="1" w:color="${LIJN}"/><w:between w:val="single" w:sz="4" w:space="1" w:color="${LIJN}"/></w:pBdr><w:spacing w:before="120" w:after="120"/>`)); }

  /** @param {string[]} kop  @param {any[][]} rijen cellen als tekst of als lijst lopen  @param {number[]} deel breedte per kolom, in verhouding  @param {boolean} getal zet alles na de eerste kolom rechts */
  tabel(kop, rijen, deel = kop.map(() => 1), getal = false) {
    const som = deel.reduce((a, b) => a + b, 0), b = deel.map(d => Math.round(d / som * BREED));
    const rand = `<w:tcBorders><w:bottom w:val="single" w:sz="4" w:space="0" w:color="${LIJN}"/></w:tcBorders>`;
    const cel = (r, k, vet) => `<w:tc><w:tcPr><w:tcW w:w="${b[k]}" w:type="dxa"/>${rand}</w:tcPr>${alinea(vet ? { t: r, vet: true, grijs: true, klein: true } : r, 'Tabel', getal && k ? '<w:jc w:val="right"/>' : '')}</w:tc>`;
    const rij = (r, vet) => `<w:tr><w:trPr><w:cantSplit/>${vet ? '<w:tblHeader/>' : ''}</w:trPr>${r.map((c, k) => cel(c, k, vet)).join('')}</w:tr>`;
    this.delen.push(`<w:tbl><w:tblPr><w:tblW w:w="${BREED}" w:type="dxa"/><w:tblLayout w:type="fixed"/><w:tblCellMar><w:left w:w="0" w:type="dxa"/><w:right w:w="140" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${b.map(v => `<w:gridCol w:w="${v}"/>`).join('')}</w:tblGrid>${kop.some(Boolean) ? rij(kop, true) : ''}${rijen.map(r => rij(r)).join('')}</w:tbl>`, alinea(''));
  }

  /** @param {Uint8Array} png  @param {string} alt beschrijving voor wie het beeld niet ziet */
  beeld(png, breed, hoog, alt) {
    const n = this.beelden.push(png), cx = Math.round(BREED * 635), cy = Math.round(cx * hoog / breed);
    this.delen.push(`<w:p><w:r><w:drawing><wp:inline xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${n}" name="Beeld ${n}" descr="${x(alt)}"/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${n}" name="beeld${n}.png"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="beeld${n}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`);
  }

  bestand() {
    const b = new TextEncoder(), rel = (id, soort, doel) => `<Relationship Id="${id}" Type="${REL}/${soort}" Target="${doel}"/>`;
    const rels = r => `${KOP}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${r}</Relationships>`;
    const stuk = {
      '[Content_Types].xml': `${KOP}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/>${[['document', 'document.main'], ['styles', 'styles'], ['numbering', 'numbering'], ['footer1', 'footer']].map(([n, t]) => `<Override PartName="/word/${n}.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.${t}+xml"/>`).join('')}<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>`,
      '_rels/.rels': rels(`${rel('r1', 'officeDocument', 'word/document.xml')}<Relationship Id="r2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>`),
      'docProps/core.xml': `${KOP}<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${x(this.titel)}</dc:title><dc:language>nl-NL</dc:language><dcterms:created xsi:type="dcterms:W3CDTF">${new Date().toISOString().slice(0, 19)}Z</dcterms:created></cp:coreProperties>`,
      'word/_rels/document.xml.rels': rels(rel('s', 'styles', 'styles.xml') + rel('n', 'numbering', 'numbering.xml') + rel('f', 'footer', 'footer1.xml') + this.beelden.map((_, i) => rel(`beeld${i + 1}`, 'image', `media/beeld${i + 1}.png`)).join('') + this.links.map((a, i) => rel(`link${i + 1}`, 'hyperlink', x(a)).replace('/>', ' TargetMode="External"/>')).join('')),
      'word/document.xml': `${KOP}<w:document ${NS}><w:body>${this.delen.join('')}<w:sectPr><w:footerReference w:type="default" r:id="f"/><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="567" w:footer="567" w:gutter="0"/></w:sectPr></w:body></w:document>`,
      'word/footer1.xml': `${KOP}<w:ftr ${NS}><w:p><w:pPr><w:tabs><w:tab w:val="right" w:pos="${BREED}"/></w:tabs></w:pPr>${loop({ t: this.voet, grijs: true, klein: true })}<w:r><w:tab/></w:r><w:r><w:rPr><w:color w:val="${GRIJS}"/><w:sz w:val="18"/></w:rPr><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText xml:space="preserve"> PAGE </w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:rPr><w:color w:val="${GRIJS}"/><w:sz w:val="18"/></w:rPr><w:t>1</w:t></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r></w:p></w:ftr>`,
      'word/numbering.xml': `${KOP}<w:numbering ${NS}><w:abstractNum w:abstractNumId="0"><w:multiLevelType w:val="hybridMultilevel"/><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="bullet"/><w:lvlText w:val="•"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="340" w:hanging="340"/></w:pPr></w:lvl></w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num></w:numbering>`,
      'word/styles.xml': `${KOP}<w:styles ${NS}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri" w:eastAsia="Calibri"/><w:color w:val="${INKT}"/><w:sz w:val="22"/><w:lang w:val="nl-NL"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="276" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>${[
        ['Title', 'Title', 'before="0" after="60"', 48, MERK, 1], ['Subtitle', 'Subtitle', 'before="0" after="360"', 24, GRIJS, 0], ['Heading1', 'heading 1', 'before="420" after="120"', 32, MERK, 1], ['Heading2', 'heading 2', 'before="260" after="80"', 25, INKT, 1],
      ].map(([id, naam, ruimte, maat, kleur, vet]) => `<w:style w:type="paragraph" w:styleId="${id}"><w:name w:val="${naam}"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:spacing w:${ruimte.replace(' ', ' w:')}/>${/^Heading/.test(id) ? `<w:outlineLvl w:val="${id.slice(-1) - 1}"/>` : ''}</w:pPr><w:rPr>${vet ? '<w:b/>' : ''}<w:color w:val="${kleur}"/><w:sz w:val="${maat}"/></w:rPr></w:style>`).join('')}<w:style w:type="paragraph" w:styleId="ListBullet"><w:name w:val="List Bullet"/><w:basedOn w:val="Normal"/><w:pPr><w:numPr><w:numId w:val="1"/></w:numPr><w:spacing w:after="60"/></w:pPr></w:style><w:style w:type="paragraph" w:customStyle="1" w:styleId="Tabel"><w:name w:val="Tabel"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:before="50" w:after="50" w:line="252" w:lineRule="auto"/></w:pPr><w:rPr><w:sz w:val="20"/></w:rPr></w:style></w:styles>`,
    };
    const lijst = Object.entries(stuk).map(([n, t]) => [n, b.encode(t)]);
    this.beelden.forEach((p, i) => lijst.push([`word/media/beeld${i + 1}.png`, p]));
    return new Blob([zip(lijst)], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
  }
}

/* ---------- zip zonder compressie ---------- */
const CRC = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n; });
const crc = d => { let c = ~0; for (const v of d) c = CRC[(c ^ v) & 255] ^ (c >>> 8); return ~c >>> 0; };
function zip(lijst) {
  const enc = new TextEncoder(), nu = new Date(), tijd = nu.getHours() << 11 | nu.getMinutes() << 5 | nu.getSeconds() >> 1, dag = (nu.getFullYear() - 1980) << 9 | (nu.getMonth() + 1) << 5 | nu.getDate();
  const uit = [], register = []; let plek = 0;
  const kop = (sig, velden) => { const d = new DataView(new ArrayBuffer(4 + velden.reduce((s, [n]) => s + n, 0))); d.setUint32(0, sig, true); let p = 4; for (const [n, v] of velden) { n === 2 ? d.setUint16(p, v, true) : d.setUint32(p, v, true); p += n; } return new Uint8Array(d.buffer); };
  for (const [naam, data] of lijst) {
    const n = enc.encode(naam), c = crc(data), gelijk = [[2, 20], [2, 0x800], [2, 0], [2, tijd], [2, dag], [4, c], [4, data.length], [4, data.length], [2, n.length], [2, 0]];
    const h = kop(0x04034b50, gelijk);
    uit.push(h, n, data); register.push(kop(0x02014b50, [[2, 20], ...gelijk, [2, 0], [2, 0], [2, 0], [4, 0], [4, plek]]), n);
    plek += h.length + n.length + data.length;
  }
  const maat = register.reduce((s, r) => s + r.length, 0);
  const einde = kop(0x06054b50, [[2, 0], [2, 0], [2, lijst.length], [2, lijst.length], [4, maat], [4, plek], [2, 0]]);
  const alles = new Uint8Array(plek + maat + einde.length); let p = 0;
  for (const d of [...uit, ...register, einde]) { alles.set(d, p); p += d.length; }
  return alles;
}
