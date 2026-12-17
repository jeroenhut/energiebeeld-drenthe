import sys,re
p=sys.argv[1];s=open(p).read()
def rep(a,b,cnt=1):
    global s
    assert s.count(a)==cnt,(a[:80],s.count(a));s=s.replace(a,b)
# 1. vinkjes netjes naast hun label
rep(".chk input{width:18px;height:18px;min-height:0;margin:0}",".chk input{width:18px;height:18px;min-height:0;min-width:0;margin:0;padding:0;flex:none;accent-color:var(--brand)}.chk{color:var(--ink);line-height:1.35;padding:6px 0}")
# 2. squircle-hoeken (G2-continu) overal; ruimere radius omdat een squircle bij dezelfde radius strakker oogt
st=s.index('<style>');en=s.index('</style>')
css=s[st:en]
css=css.replace('border-radius:999px','border-radius:15px').replace('border-radius:99px','border-radius:15px')
css=re.sub(r'border-radius:(\d+)px\b',lambda m:f'border-radius:{int(m.group(1)) if int(m.group(1))<=3 or int(m.group(1))==15 else round(int(m.group(1))*1.5)}px',css)
css+='\n@supports (corner-shape:squircle){*,*::before,*::after{corner-shape:squircle}}\n'
s=s[:st]+css+s[en:]
# submenu: duidelijker knoppen
rep(".subnav nav a{font-size:15px;font-weight:600;min-height:40px;padding:0 14px;color:#fff;border:1px solid rgba(255,255,255,.35);border-radius:15px}",
    ".subnav nav a{font-size:15px;font-weight:600;min-height:40px;padding:0 16px;color:#fff;background:rgba(255,255,255,.13);border:1.5px solid rgba(255,255,255,.6);border-radius:15px}")
rep(".subnav nav a:hover{background:rgba(255,255,255,.12)}",".subnav nav a:hover{background:rgba(255,255,255,.25)}")
# 3. vergelijken: eerst alle gemeenten, dan wijken binnen een gekozen gemeente
rep("let cmode='wijk',","let cmode='gem',")
rep('<div class="seg" id="c-mode"><button data-m="wijk" aria-pressed="true">Wijken in gemeente</button><button data-m="gem">Alle gemeenten</button></div>',
    '<div class="seg" id="c-mode"><button data-m="gem" aria-pressed="true">Alle Drentse gemeenten</button><button data-m="wijk">Wijken binnen een gemeente</button></div><label for="c-gem" id="c-geml" hidden>Gemeente<select id="c-gem"></select></label>')
rep("function renderCmp(){","function renderCmp(){{const cg=$('c-gem');if(!cg.options.length)cg.innerHTML=D.areas.filter(a=>a.n==='gemeente').map(a=>a.g).sort((a,b)=>a.localeCompare(b,'nl')).map(g=>`<option>${esc(g)}</option>`).join('');cg.value=sel.g;$('c-geml').hidden=cmode!=='wijk'}")
rep("$('c-mode').onclick=","$('c-gem').onchange=e=>{sel={g:e.target.value,w:'Hele gemeente',b:null};save();renderCmp()};\n$('c-mode').onclick=")
open(p,'w').write(s)
