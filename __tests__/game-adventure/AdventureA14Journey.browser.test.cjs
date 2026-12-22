const journey=require('./expeditionJourney.cjs')
const duo=!!process.env.LOCAL_SIGNAL
const routes=[
    ['Covil do Dragão',186,4],['Covil do Dragão',191,7],
    ['Masmorra',duo?1212:334,duo?1:9],
    ['Catedral Congelada',duo?349:64,duo?6:7],
    ['Floresta Esquecida',duo?1097:80,duo?4:9],
    ['Trono Infernal',duo?302:39,duo?7:4],
    ['Necrópole',duo?902:423,duo?4:7],
    ['Templo Celestial',duo?617:6910,duo?1:3],
    ['Vazio Abissal',duo?772:4788,duo?9:11],
]
for(const [label,seed,room] of routes){
    if(!process.env.ROUTE || process.env.ROUTE.split(',').includes(String(seed)))journey(label,String(seed),room,true)
}
