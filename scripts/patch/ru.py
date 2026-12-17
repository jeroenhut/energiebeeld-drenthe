import sys
p=sys.argv[1];s=open(p).read()
def rep(a,b,cnt=1):
    global s
    assert s.count(a)==cnt,(a[:90],s.count(a));s=s.replace(a,b)
# ---- kaartlagen als knoppen i.p.v. losse vinkjes ----
rep('<label class="chk"><input type="checkbox" id="ib-kaart"> Bedrijventerreinen tonen (IBIS 2024)</label>\n        <label class="chk"><input type="checkbox" id="wb-kaart"> Woningbouwplannen tonen (Nationale Woningbouwkaart)</label>',
    '<div><div class="sm mute" style="margin-bottom:4px">Extra kaartlagen</div><div class="seg lagen"><button type="button" data-cb="ib-kaart" aria-pressed="false">Bedrijventerreinen</button><button type="button" data-cb="wb-kaart" aria-pressed="false">Woningbouwplannen</button></div><input type="checkbox" id="ib-kaart" hidden><input type="checkbox" id="wb-kaart" hidden></div>')
rep('<div class="side"><label class="chk"><input type="checkbox" id="ib-opl"> Bedrijventerreinen tonen (IBIS 2024)</label>',
    '<div class="side"><div><div class="sm mute" style="margin-bottom:4px">Extra kaartlaag</div><div class="seg lagen"><button type="button" data-cb="ib-opl" aria-pressed="false">Bedrijventerreinen</button></div><input type="checkbox" id="ib-opl" hidden></div>')
rep("$('wb-kaart').onchange=","document.addEventListener('click',e=>{const b=e.target.closest('.lagen button[data-cb]');if(!b)return;const c=$(b.dataset.cb);c.checked=!c.checked;b.setAttribute('aria-pressed',String(c.checked));c.dispatchEvent(new Event('change'))});\n$('wb-kaart').onchange=")
rep(".chk input{",".lagen button[aria-pressed=false]::before{content:'+ ';opacity:.6}.lagen button[aria-pressed=true]::before{content:'✓ '}\n.chk input{")
# ---- gemeentekeuze bovenaan Woningbouw en Bedrijventerreinen (gedeeld) ----
gsel=lambda i:f'<label for="{i}" class="rugem">Gemeente<select id="{i}"><option value="">Alle Drentse gemeenten</option></select></label>'
rep('<div class="kpis" id="ib-kpi" style="margin-top:16px"></div>',gsel('ib-gem')+'<div class="kpis" id="ib-kpi" style="margin-top:16px"></div>')
rep('<div class="kpis" id="wb-kpi" style="margin-top:16px"></div>',gsel('wb-gem')+'<div class="kpis" id="wb-kpi" style="margin-top:16px"></div>')
rep('<label for="wb-gem">Gemeente<select id="wb-gem"><option value="">Alle gemeenten</option></select></label><button id="cp-wb">','<button id="cp-wb">')
rep(".chk input{",".rugem{margin-top:18px;max-width:320px;font-weight:600;color:var(--ink)}.rugem select{font-weight:500}\n.chk input{")
# woningbouw: gemeentelijst = alle 12 gemeenten
rep("$('wb-gem').innerHTML='<option value=\"\">Alle gemeenten</option>'+[...new Set(WB.t.map(t=>t.gem))]","$('wb-gem').innerHTML='<option value=\"\">Alle Drentse gemeenten</option>'+[...new Set(D.areas.filter(a=>a.n==='gemeente').map(a=>a.g))]")
rep("$('wb-gem').onchange=e=>{woGem=e.target.value;","$('wb-gem').value=woGem;$('wb-gem').onchange=e=>{woGem=e.target.value;")
# bij openen: gedeelde keuze toepassen
rep("  M10.render();redraw()}","  if($('wb-gem').value!==woGem){$('wb-gem').value=woGem;wbRefresh();if(woGem&&G.g[woGem])M10.zoomTo(G.g[woGem]);else M10.reset()}\n  M10.render();redraw()}")
# bedrijventerreinen filteren op dezelfde gemeente (woGem)
rep("function renderIbTable(){const rows=IB.t.map(","function ibL(){return IB.t.filter(t=>!woGem||t.gem===woGem)}\nfunction renderIbTable(){const rows=ibL().map(")
rep("function renderIbSum(){const T=IB.t,","function renderIbSum(){const T=ibL(),")
rep("K(nf(T.length),'bedrijventerreinen (IBIS 2024)')","K(nf(T.length),`bedrijventerreinen${woGem?' in '+esc(woGem):''} (IBIS 2024)`)")
rep("return{items:IB.t.map(t=>({k:t.id,p:t.p,zp:t.zp,t,name:t.nm})),color,","return{items:ibL().map(t=>({k:t.id,p:t.p,zp:t.zp,t,name:t.nm})),color,")
rep("    renderIbSum();renderIbTable()}\n  M9.render();redraw()}",
    """    $('ib-gem').innerHTML='<option value="">Alle Drentse gemeenten</option>'+D.areas.filter(a=>a.n==='gemeente').map(a=>a.g).sort((a,b)=>a.localeCompare(b,'nl')).map(g=>`<option>${esc(g)}</option>`).join('');
    $('ib-gem').onchange=e=>{woGem=e.target.value;M9.unlock();renderIbSum();renderIbTable();M9.render();if(woGem&&G.g[woGem])M9.zoomTo(G.g[woGem]);else M9.reset()};
    renderIbSum();renderIbTable()}
  if($('ib-gem').value!==woGem){$('ib-gem').value=woGem;renderIbSum();renderIbTable();M9.render();if(woGem&&G.g[woGem])M9.zoomTo(G.g[woGem]);else M9.reset()}
  M9.render();redraw()}""")
rep("...IB.t.map(t=>[t.id,t.nm,t.kern,t.gem","...ibL().map(t=>[t.id,t.nm,t.kern,t.gem")
open(p,'w').write(s)
s=open(p).read();s=s.replace("#v-kaart .seg button","#v-kaart .seg:not(.lagen) button");open(p,"w").write(s)
