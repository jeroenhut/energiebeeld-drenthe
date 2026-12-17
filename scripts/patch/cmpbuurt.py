import sys
p=sys.argv[1];s=open(p).read()
def rep(a,b,cnt=1):
    global s
    assert s.count(a)==cnt,(a[:90],s.count(a));s=s.replace(a,b)
rep('<button data-m="wijk">Wijken binnen een gemeente</button></div><label for="c-gem" id="c-geml" hidden>Gemeente<select id="c-gem"></select></label>',
    '<button data-m="wijk">Wijken binnen een gemeente</button><button data-m="buurt">Buurten</button></div><label for="c-gem" id="c-geml" hidden>Gemeente<select id="c-gem"></select></label><label for="c-wijk" id="c-wijkl" hidden>Wijk<select id="c-wijk"></select></label>')
rep("let cmode='gem',","let cWijk='',cmode='gem',")
old="cg.value=sel.g;$('c-geml').hidden=cmode!=='wijk'}const rows=D.areas.filter(a=>cmode==='wijk'?a.n==='wijk'&&a.g===sel.g:a.n==='gemeente').map(a=>({a,naam:cmode==='wijk'?wn(a.w):a.g,...a.s,...a.r,kwa:KW(a,'kwa'),kwi:KW(a,'kwi')}));"
new="""cg.value=sel.g;$('c-geml').hidden=cmode==='gem';$('c-wijkl').hidden=cmode!=='buurt';
    $('c-wijk').innerHTML='<option value="">Alle wijken</option>'+D.areas.filter(a=>a.n==='wijk'&&a.g===sel.g).map(a=>`<option value="${esc(a.w)}">${esc(wn(a.w))}</option>`).join('');$('c-wijk').value=cWijk}
  const rows=cmode==='buurt'?D.buurten.filter(b=>b[0]===sel.g&&(!cWijk||b[1]===cWijk)).map(b=>{const omk=b[6]>0&&b[7]!=null?b[7]/b[6]:null;return{a:{n:'buurt',g:b[0],w:b[1],b:b[2]},naam:b[2],hh:b[9],afname_MWh:b[3],invoeding_MWh:b[4],teruglevering_pct:b[5],piek_afname_MW:b[6],piek_invoeding_MW:b[7],kwa:b[9]>=50?b[10]:null,kwi:b[9]>=50?b[11]:null,uren_netto_teruglevering:null,omk,klasse:PK(omk)}})
    :D.areas.filter(a=>cmode==='wijk'?a.n==='wijk'&&a.g===sel.g:a.n==='gemeente').map(a=>({a,naam:cmode==='wijk'?wn(a.w):a.g,...a.s,...a.r,kwa:KW(a,'kwa'),kwi:KW(a,'kwi')}));"""
rep(old,new)
rep("$('c-title').textContent=cmode==='wijk'?`Wijken in ${sel.g}`:'Alle Drentse gemeenten';","$('c-title').textContent=cmode==='buurt'?`Buurten in ${cWijk?wn(cWijk)+', ':''}${sel.g}`:cmode==='wijk'?`Wijken in ${sel.g}`:'Alle Drentse gemeenten';")
rep("<td>${isW(r.a)?nf(r.kwa,2):'n.v.t.'}</td><td>${isW(r.a)?nf(r.kwi,2):'n.v.t.'}</td>","<td>${(r.a.n==='buurt'?r.kwa!=null:isW(r.a))?nf(r.kwa,2):'n.v.t.'}</td><td>${(r.a.n==='buurt'?r.kwi!=null:isW(r.a))?nf(r.kwi,2):'n.v.t.'}</td>")
rep("<td>${nf(r.piek_afname_MW,1)}</td><td>${nf(r.piek_invoeding_MW,1)}</td>","<td>${nf(r.piek_afname_MW,cmode==='buurt'?2:1)}</td><td>${nf(r.piek_invoeding_MW,cmode==='buurt'?2:1)}</td>")
rep("function renderCmpVis(){const hasHH=cmode==='wijk';","function renderCmpVis(){const hasHH=cmode!=='gem';")
rep("<span>${cmode==='wijk'?'wijken':'gemeenten'}</span>","<span>${cmode==='buurt'?'buurten':cmode==='wijk'?'wijken':'gemeenten'}</span>")
s=s.replace("const r=cRows[+g.dataset.i];go(r.a.g,r.a.w)}","const r=cRows[+g.dataset.i];go(r.a.g,r.a.w,r.a.b)}")
s=s.replace("const r=cRows[+tr.dataset.i];go(r.a.g,r.a.w)}","const r=cRows[+tr.dataset.i];go(r.a.g,r.a.w,r.a.b)}")
rep("$('c-gem').onchange=e=>{sel={g:e.target.value,w:'Hele gemeente',b:null};save();renderCmp()};","$('c-gem').onchange=e=>{sel={g:e.target.value,w:'Hele gemeente',b:null};cWijk='';save();renderCmp()};\n$('c-wijk').onchange=e=>{cWijk=e.target.value;renderCmp()};")
open(p,'w').write(s)
