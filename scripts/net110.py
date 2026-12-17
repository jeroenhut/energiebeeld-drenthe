# Voegt een schematisch 110 kV-net toe aan net.json (tk.s110), op basis van het netschema 110 kV Groningen-Drenthe (14-10-2024)
import json,math,sys
p=sys.argv[1] if len(sys.argv)>1 else 'data/net.json'
n=json.load(open(p));T=n['tk']
X=lambda lon:round(3959+(lon-6.505)*10278);Y=lambda lat:round(-191+(53.215-lat)*17043)
# naam, lon, lat, type (o=onderstation, k=klant/productie), vg, T-punt (index in TenneT-kaart) of None
S=[("Marsdijk",6.565,53.015,'o','MAK',[4588,3249]),("Norg UGS",6.445,53.155,'k',None,None),("Beilen",6.51,52.86,'o','BL',[4588,5437]),
   ("Wijster Oosterscheveld",6.55,52.81,'o',None,[4588,7227]),("GAVI Wijster",6.535,52.795,'k',None,None),("Hoogeveen",6.48,52.72,'o','HGV',[4295,8520]),
   ("Dedemsvaart",6.46,52.60,'o','DDV',[3852,10264]),("Ommen Dante",6.42,52.52,'o','OMD',[3368,12250]),("Hardenberg",6.62,52.575,'o',None,[5124,10858]),
   ("Coevorden",6.74,52.66,'o','CVD',[6442,9515]),("Coevorden Europark",6.775,52.645,'k',None,None),("Veenoord",6.86,52.725,'o','VO',[7808,8520]),
   ("NAM Schoonebeek",6.88,52.655,'k',None,None),("Emmtec",6.895,52.775,'k',None,None),("Bargermeer",6.92,52.78,'o','BGMR',[8491,6829]),
   ("Emmen Weerdinge",6.96,52.815,'o','EMW',None),("Klazienaveen Zwet",6.99,52.73,'o','KZVZ',[8783,7824]),("Musselkanaal Zandberg",7.02,52.925,'o','MSKZ',[9227,4736]),
   ("Musselkanaal Dobbestroom",7.00,52.945,'k',None,None),("Stadskanaal",6.95,53.0,'o','SKN',[9026,3791]),("Gasselte Kraanlanden",6.79,52.97,'o','GLTK',[7465,3592]),
   ("Veendam",6.87,53.10,'o','VDM',[8051,1802]),("Aardgasbuffer Zuidwending",7.005,53.09,'k',None,None),("Kropswolde",6.70,53.15,'o','KWD',[6392,509]),
   ("Groningen (stad)",6.60,53.215,'o','GNHU',[5026,-287]),("Winschoten",7.03,53.14,'o',None,[9807,608]),
   ("Meppel",6.20,52.70,'o','MP',[830,9062]),("Steenwijk",6.12,52.79,'o','SW',[342,7570]),("Zwartsluis",6.08,52.64,'o','ZS',[-48,9958]),
   ("Oosterwolde",6.29,52.99,'o','OS OOSTERWOLDE 10-1i',[1512,3592]),("Wolvega",5.99,52.88,'o','OS WOLVEGA 10-2i',[-1317,5581])]
st=[dict(n=a,c=(t if t else [X(lo),Y(la)]),t=ty,vg=vg,ben=0 if t else 1) for a,lo,la,ty,vg,t in S]
G={s['n']:s['c'] for s in T['st'] if s['g'] and s['n']}
for k in ['Zeyerveen','Meeden','Vierverlaten','Zwolle']: st.append(dict(n=k,c=G[k],t='g',vg={'Zeyerveen':'ZYV','Vierverlaten':'VVL10'}.get(k),ben=0))
names={s['n'] for s in st}
# verbindingen: a, b, aantal circuits, capaciteit MVA per circuit (None = onbekend), bron s=netschema, t=TenneT, kaart=TenneT-netkaart; knelpunt
E=[("Zeyerveen","Marsdijk",2,137,'s',0),("Zeyerveen","Norg UGS",1,None,'s',0),("Zeyerveen","Beilen",2,None,'s',0),("Beilen","Wijster Oosterscheveld",1,300,'s',0),
   ("Beilen","Veenoord",1,220,'s',0),("Beilen","Musselkanaal Zandberg",1,114,'s',0),("Wijster Oosterscheveld","GAVI Wijster",1,91,'s',0),
   ("Wijster Oosterscheveld","Hoogeveen",1,300,'s',0),("Hoogeveen","Dedemsvaart",1,91,'s',0),("Hoogeveen","Hardenberg",1,None,'s',0),("Dedemsvaart","Hardenberg",1,None,'s',0),
   ("Hardenberg","Ommen Dante",1,152,'s',1),("Hardenberg","Coevorden",1,None,'s',0),("Coevorden","Coevorden Europark",1,127,'s',0),("Coevorden","Veenoord",1,None,'s',0),
   ("Zwolle","Ommen Dante",2,270,'s',0),("Ommen Dante","Coevorden",1,270,'s',0),("Ommen Dante","Veenoord",1,270,'s',0),
   ("Veenoord","Emmen Weerdinge",1,None,'s',0),("Veenoord","NAM Schoonebeek",1,181,'s',0),("Emmen Weerdinge","Bargermeer",1,None,'s',0),
   ("Bargermeer","Emmtec",2,46,'s',0),("Bargermeer","Klazienaveen Zwet",2,152,'s',0),("Bargermeer","Meeden",1,137,'s',0),("Bargermeer","Musselkanaal Zandberg",1,None,'t',1),
   ("Musselkanaal Zandberg","Stadskanaal",1,134,'s',0),("Musselkanaal Zandberg","Musselkanaal Dobbestroom",1,63,'s',0),("Stadskanaal","Meeden",1,134,'s',0),
   ("Gasselte Kraanlanden","Groningen (stad)",2,None,'s',0),("Gasselte Kraanlanden","Veendam",1,103,'s',0),("Veendam","Meeden",2,111,'s',0),
   ("Kropswolde","Groningen (stad)",2,238,'s',0),("Kropswolde","Meeden",2,238,'s',0),("Groningen (stad)","Vierverlaten",2,299,'s',0),
   ("Aardgasbuffer Zuidwending","Meeden",2,None,'s',0),("Winschoten","Meeden",2,None,'s',0),
   ("Meppel","Steenwijk",1,None,'kaart',0),("Meppel","Zwartsluis",1,None,'kaart',0),("Zwartsluis","Zwolle",1,None,'kaart',0)]
for a,b,*_ in E: assert a in names and b in names,(a,b)
T['s110']=dict(st=st,e=[list(e) for e in E])
json.dump(n,open(p,'w'),ensure_ascii=False,separators=(',',':'))
print(len(st),len(E))
