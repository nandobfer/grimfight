import {it,expect,vi} from 'vitest'
import {writeFileSync} from 'node:fs'
const runtime=await vi.hoisted(async()=>{
    const {createPhaserRuntimeStub}=await import('../support/phaserRuntimeStub')
    return Object.assign(globalThis,{Phaser:createPhaserRuntimeStub()}).Phaser
})
vi.mock('phaser',()=>new Proxy({__esModule:true},{get:(o,k)=>k==='default'?runtime:k in o?Reflect.get(o,k):Reflect.get(runtime,k),has:()=>true}))
import '../support/creatureWorld'
import {MonsterRegistry} from '../../src/game/creature/monsters/MonsterRegistry'
import {CharacterRegistry} from '../../src/game/creature/CharacterRegistry'
import {heroFactor} from '../../src/game/systems/Adventure/Expedition/AdventureBalance'
import {heroRange} from '../../src/game/systems/Adventure/Lobby/AdventureHeroCatalog'
import {pilots} from '../../src/game/systems/Adventure/AdventureTypes'
import {generate, type Config, type DungeonLayout} from '../../src/game/systems/Adventure/Dungeon/DungeonGenerator'
import {dungeonChoices} from '../../src/game/systems/Adventure/Dungeon/DungeonThemeRegistry'
import {encounters} from '../../src/game/systems/Adventure/Dungeon/DungeonEncounters'
import {AdventureExperience, type Experience} from '../../src/game/systems/Adventure/Expedition/AdventureExperience'
import {enemyFactors} from '../../src/game/systems/Adventure/Expedition/AdventureBalance'
import {bossPlan} from '../../src/game/systems/Adventure/Expedition/AdventureBossPlan'
import {economyLayout} from '../../src/game/systems/Adventure/Dungeon/DungeonEconomyLayout'

function route(map:DungeonLayout){
    const start=map.room('entrada').id, parent=new Map([[start,-1]])
    for(const [i] of parent) for(const {a,b} of map.links){
        const n=a===i?b:b===i?a:-1
        if(n>=0&&!parent.has(n))parent.set(n,i)
    }
    return (goal:number)=>{
        const rooms=[]
        for(let i=goal;i>=0;i=parent.get(i)!)rooms.push(i)
        return rooms
    }
}

it('mede rotas, progressão individual e escala em todos os tamanhos de grupo',()=>{
    const teams={
        melee:pilots.filter(id=>heroRange(CharacterRegistry.definition(id).profile.baseAttackRange)==='melee'),
        ranged:pilots.filter(id=>heroRange(CharacterRegistry.definition(id).profile.baseAttackRange)==='ranged'),
        support:['melo','jacrost','helyna','lalatina','melisandre','chichi'],
        mixed:['maximus','vania','melo','arthas','yue','grok'],
    }
    const matrix=new Map<string,{runs:number;health:number;pressure:number}>()
    const defs=MonsterRegistry.definitions(), cr=new Map(defs.map(d=>[d.name,d.challengeRating]))
    const rows=['theme,size,seed,floor,route,groups,population,cr,treasure,level,xp,bossXP,nextLevel,nextXP,npcLevel,npcXP,hpSolo,hpFull,powerFull']
    for(const {id:theme} of dungeonChoices) for(const size of ['small','medium','large'] as const) for(const seed of [42,108,133,182]){
        const states=new Map<string,Experience>()
        for(let floor=1;floor<=20;floor++){
            const c:Config={theme,size,floor,seed},map=generate(c),path=route(map)
            const groups=encounters(map,c,defs), sources=groups.flatMap(g=>g.members.map(u=>({id:u.id,room:g.room,strong:cr.get(u.name)!>cr.get('skeleton')!})))
            const direct=path(map.room('chefe').id), partial=[...direct,...path(map.room('loja').id)]
            for(const [key,visited] of Object.entries({direct,partial,full:map.rooms.map(r=>r.id)})){
                const chosen=groups.filter(g=>visited.includes(g.room)), xp=new AdventureExperience(states.get(key))
                xp.join(1,states.get(key+'npc'))
                xp.prepare(floor,sources)
                for(const u of sources) if(visited.includes(u.room)) xp.claim(u.id)
                const before=xp.snapshot(),boss=xp.claim('king'), npc=xp.member(1)!
                expect(xp.claim('king')).toBe(0)
                expect(npc.total).toBe(xp.progress.total)
                states.set(key,xp.snapshot());states.set(key+'npc',npc)
                if(![1,2,5,10,15,20].includes(floor))continue
                for(let h=1;h<=4;h++)for(let n=0;n<=6-h;n++){
                    const {hp,power}=enemyFactors(floor,h,n)
                    if(!Number.isFinite(hp+power)||hp<=0||power<=0)throw Error(JSON.stringify({c,h,n}))
                    for(const [style,team] of Object.entries(teams)){
                        const ids=team.slice(0,h+n)
                        const health=ids.reduce((sum,id)=>sum+CharacterRegistry.definition(id).profile.baseMaxHealth*heroFactor(before.level),0)
                        const pressure=chosen.reduce((sum,g)=>sum+g.cost*power,0)
                        if(ids.length!==h+n||!Number.isFinite(health+pressure)||health<=0)throw Error(JSON.stringify({c,style,h,n}))
                        const bucket=[style,h,n,floor,key].join(',')
                        const stats=matrix.get(bucket)??{runs:0,health:0,pressure:0}
                        stats.runs++;stats.health+=health;stats.pressure+=pressure
                        matrix.set(bucket,stats)
                    }
                }
                const full=enemyFactors(floor,4,2)
                rows.push([theme,size,seed,floor,key,chosen.length,chosen.flatMap(g=>g.members).length,chosen.reduce((v,g)=>v+g.cost,0).toFixed(2),!!map.treasure,before.level,before.xp,boss,xp.progress.level,xp.progress.xp,npc.level,npc.xp,enemyFactors(floor,1,0).hp,full.hp,full.power].join(','))
            }
        }
    }
    if(process.env.A14)writeFileSync('docs/evidence/gri-189/balance/progression.csv',rows.join('\n')+'\n')
    if(process.env.A14)writeFileSync('docs/evidence/gri-189/balance/formations.csv',[
        'style,humans,npcs,floor,route,runs,meanBaseHealth,meanCRTimesPower',
        ...Array.from(matrix,([key,s])=>[key,s.runs,(s.health/s.runs).toFixed(2),(s.pressure/s.runs).toFixed(3)].join(',')),
    ].join('\n')+'\n')
},60000)

it.runIf(!!process.env.A14)('seleciona reservas próximas para jornadas reais',()=>{
    for(const {id:theme} of dungeonChoices){
        const found=[]
        for(let seed=1;seed<10000 && found.length<4;seed++){
            const c={theme,size:'small',floor:1,seed} as const,map=generate(c)
            if(!map.treasure)continue
            const path=route(map), t=path(map.treasure.room), shop=path(map.room('loja').id)
            if(t.length!==3||shop.length>4||!shop.includes(t[1]))continue
            const groups=encounters(map,c,MonsterRegistry.definitions())
            if(groups.some(g=>g.room===t[1]&&g.members.length>1))continue
            found.push([seed,t[1],bossPlan(c).monster,economyLayout(map,c).chests[1].id])
        }
        console.log(theme,JSON.stringify(found))
    }
},60000)
