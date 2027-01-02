import { it, expect, vi, afterEach } from "vitest"
const runtime = await vi.hoisted(async () => {
    const { createPhaserRuntimeStub } = await import("../support/phaserRuntimeStub")
    return Object.assign(globalThis, { Phaser: createPhaserRuntimeStub() }).Phaser
})
vi.mock(
    "phaser",
    () =>
        new Proxy(
            { __esModule: true },
            {
                get: (o, k) => (k === "default" ? runtime : k in o ? Reflect.get(o, k) : Reflect.get(runtime, k)),
                has: () => true,
            },
        ),
)
import { createCombatArena } from "../support/combatArena"
import { CharacterRegistry } from "../../src/game/creature/CharacterRegistry"
import { MonsterRegistry } from "../../src/game/creature/monsters/MonsterRegistry"
import { Arrow } from "../../src/game/objects/Projectile/Arrow"
import { EdnoSpectralShield } from "../../src/game/fx/EdnoSpectralShield"
import { AudioDirector } from "../../src/game/systems/Audio/AudioDirector"
import type { Voice } from "../../src/game/systems/Audio/AudioMixer"
import { EventEmitter } from "node:events"
import { LAHERCE_VOLLEY_ARROWS } from "../../src/game/creature/classes/LaherceVolley"
import { EventBus } from "../../src/game/tools/EventBus"
import { Freeze } from "../../src/game/objects/StatusEffect/Freeze"
import { WoodlandBind } from "../../src/game/objects/StatusEffect/WoodlandBind"
import { Hot } from "../../src/game/objects/StatusEffect/Hot"
import { ChainLightning } from "../../src/game/systems/ChainLightning/ChainLightning"
import { AdventureCombatEvents } from "../../src/game/systems/Adventure/Multiplayer/AdventureCombatEvents"
import { AdventureA10Events } from "../../src/game/systems/Adventure/Multiplayer/AdventureA10Events"
import { AdventureReplication, type Participant } from "../../src/game/systems/Adventure/Multiplayer/AdventureReplication"
import type { AdventureEconomyReplication } from "../../src/game/systems/Adventure/Multiplayer/AdventureEconomyReplication"
import type { DungeonVisibility } from "../../src/game/systems/Adventure/Dungeon/DungeonVisibility"
import { collectedGold } from "../../src/game/systems/Adventure/Multiplayer/AdventureEconomyReplication"
import type { AdventureSession } from "../../src/game/systems/Adventure/Multiplayer/AdventureSession"
import { AdventureEconomy } from "../../src/game/systems/Adventure/Economy/AdventureEconomy"
import { AdventureLoot } from "../../src/game/systems/Adventure/Economy/AdventureLoot"
import { ItemRegistry } from "../../src/game/systems/Items/ItemRegistry"
import { profiles,profile } from "../../src/game/systems/Audio/CombatAudioProfiles"
import { announce } from "../../src/game/systems/Audio/CombatAudio"
import { applyStrikeImpact } from "../../src/game/systems/MonsterAttacks/StrikeResolver"
import { TowerMonsterAbility } from "../../src/game/systems/MonsterAttacks/TowerMonsterAbility"
import { CombatClock } from "../../src/game/systems/CombatClock"

afterEach(()=>{ EventBus.emit("gamestate","idle") })

function arena() {
    const world = createCombatArena()
    const { scene } = world
    const emit = vi.fn(),
        play = vi.fn()
    Object.assign(scene, { audioDirector: { emit, play, canHear: () => true } })
    const enemy = world.addEnemy(MonsterRegistry.create("zombie", scene), 50, 20)
    enemy.health = 100000
    const hero = (name: string) => {
        const u = world.addPlayer(CharacterRegistry.create(name, scene, name))
        u.target = enemy
        return u
    }
    return { ...world, hero, enemy, emit, play, cues: () => emit.mock.calls.map(([k]) => k) }
}

it("Rei na Torre fora da masmorra: congelar cancela; restaurar mantém só a preparação",()=>{
    const {scene,addEnemy,hero,cues,play}=arena()
    const player=hero("maximus")
    const king=addEnemy(MonsterRegistry.create("skeleton_king",scene),50,20)
    const clock=new CombatClock()
    scene.combatClock=clock
    Object.defineProperty(scene,"appearance",{value:{theme:"necropolis"}})
    Object.assign(scene.audioDirector!,{audible:()=>true,dungeonMetric:vi.fn(),sees:()=>true})
    const ability=new TowerMonsterAbility(king,undefined,{externalWarning:()=>true})
    const strike={kind:0,origin:king,points:[player],length:0,radius:90,duration:600,remaining:600,angle:0}
    const cast={strike,animation:"attacking1" as const,impact:vi.fn()}
    ability.start(cast)
    king.emit("frozen")
    clock.advance(strike.duration)
    ability.tick(strike.duration)
    expect(cast.impact).not.toHaveBeenCalled()
    ability.start(cast,strike.duration/2)
    ability.tick(strike.duration)
    expect(cast.impact).toHaveBeenCalledOnce()
    expect(cues()).toEqual([])
    expect(play.mock.calls.map(c=>c[0])).toEqual(["royal-strike-warning","royal-strike-build","royal-strike-build","royal-strike-burst"])
})

it("Maximus manifesta e absorve; Megumin separa contato de fogo e explosão", () => {
    const { hero, cues, enemy, resolveProjectiles } = arena()
    const knight = hero("maximus")
    knight.castAbility()
    knight.takeDamage(1, enemy, "normal")
    expect(cues()).toEqual(["legionSteel", "legionRise", "absorb"])
    const mage = hero("megumin")
    mage.landAttack()
    resolveProjectiles()
    const before = enemy.health
    mage.castAbility()
    expect(enemy.health).toBeLessThan(before)
    expect(cues().slice(3)).toEqual(["fireball", "fireHit", "explosion"])
})

it("Laherce solta a salva uma vez e libera os ouvintes de todas as flechas após contato", () => {
    const { hero, cues, emit, resolveProjectiles } = arena()
    const archer = hero("laherce")
    const before=EventBus.listenerCount("gamestate")
    archer.castAbility()
    expect(EventBus.listenerCount("gamestate")).toBe(before+LAHERCE_VOLLEY_ARROWS)
    expect(cues()).toEqual(["arrow"])
    expect(emit.mock.calls[0][3]).toBe(true)
    resolveProjectiles()
    expect(cues().slice(1)).toEqual(Array.from({length:LAHERCE_VOLLEY_ARROWS},()=>expect.stringMatching(/^(arrowHit|critical-pierce-flesh)$/)))
    expect(EventBus.listenerCount("gamestate")).toBe(before)
})

it.each([0,160])("salva mista de Laherce com intervalo de %i ms inicia só o contato representativo",async delay=>{
    const {scene,hero,enemy,addEnemy,overlaps,enemyTeam}=arena()
    const archer=hero("laherce")
    const bone=addEnemy(MonsterRegistry.create("skeleton",scene),51,20)
    const guard=addEnemy(MonsterRegistry.create("zombie",scene),52,20)
    guard.shield=100000
    bone.health=100000
    const health=[enemy.health,bone.health,guard.health]
    const starts:string[]=[]
    const director=new AudioDirector(Object.assign(scene,{game:{events:new EventEmitter()},events:new EventEmitter(),
        sound:{},cameras:{main:{midPoint:enemy,worldView:{width:800}}}}))
    Object.assign(director,{mixer:{ctx:{state:"running"},cache:{ready:()=>({})},stop:vi.fn(),
        start:(v:Voice)=>{starts.push(v.key);return true}}})
    scene.audioDirector=director
    const emitted=vi.spyOn(director,"emit")
    const clock=vi.spyOn(performance,"now").mockReturnValue(1000)
    Object.assign(scene,{combatClock:{nowMs:1000}})
    vi.spyOn(archer,"tryCrit").mockReturnValue(false).mockReturnValueOnce(false).mockReturnValueOnce(true)
    try{
        archer.castAbility()
        const shots=overlaps.filter(o=>o.projectile instanceof Arrow && o.group===enemyTeam)
        expect(shots).toHaveLength(LAHERCE_VOLLEY_ARROWS)
        const targets=[enemy,enemy,bone,guard]
        shots[0].callback(shots[0].projectile,enemy)
        if(delay){
            await Promise.resolve()
            expect(starts).toEqual(["arrow","arrowHit"])
            expect(shots[1].projectile.active).toBe(true)
            clock.mockReturnValue(1000+delay)
            Object.assign(scene.combatClock,{nowMs:1000+delay})
        }
        shots.slice(1).forEach((o,i)=>o.callback(o.projectile,targets[(i+1)%targets.length]))
        await Promise.resolve()
        expect(enemy.health).toBeLessThan(health[0])
        expect(bone.health).toBeLessThan(health[1])
        expect(guard.health).toBe(health[2])
        expect(guard.shield).toBeLessThan(100000)
        expect(emitted.mock.calls.map(([key])=>key)).toEqual(expect.arrayContaining([
            "arrowHit","critical-pierce-flesh","hit-pierce-bone","absorb"
        ]))
        expect(starts).toEqual(["arrow",delay?"arrowHit":"absorb"])
        expect(director.grouped).toBe(shots.length-1)
    }finally{clock.mockRestore();director.dispose()}
})

it("Banguela mantém dano normal e contato de fogo salvo quando absorvido",()=>{
    const {hero,enemy,cues,resolveProjectiles}=arena()
    const u=hero("banguela")
    const damage=vi.spyOn(enemy,"takeDamage")
    const before=enemy.health
    u.landAttack()
    resolveProjectiles()
    expect(damage.mock.calls[0][2]).toBe("normal")
    expect(enemy.health).toBeLessThan(before)
    enemy.shield=100000
    u.landAttack()
    resolveProjectiles()
    expect(cues()).toEqual(["fireball","fireHit","fireball","absorb"])
})

it("a interceptação de Edno emite só um bloqueio com atacante e defensor",()=>{
    const {hero,scene,enemy,emit,cues,overlaps,resolveProjectiles}=arena()
    const edno=hero("edno"), ally=hero("frank")
    enemy.target=ally
    Object.assign(scene,{projectiles:{add:vi.fn(),remove:vi.fn(),contains:()=>false}})
    const barrier=new EdnoSpectralShield(edno,1,()=>{})
    try{
        const shield=overlaps.find(o=>o.group===scene.projectiles)!
        const before=ally.health
        const arrow=new Arrow(scene,enemy.x,enemy.y,enemy).fire(ally)
        shield.callback(shield.projectile,arrow)
        shield.callback(shield.projectile,arrow)
        resolveProjectiles()
        expect(arrow.active).toBe(false)
        expect(ally.health).toBe(before)
        expect(cues()).toEqual(["aegisRise","aegisHum","arrow","aegisBlock"])
        expect(emit.mock.calls[3].slice(2,5)).toEqual([enemy,false,edno])
    }finally{barrier.cleanup()}
})

it("cura exige vida recuperada e morte acompanha o golpe letal",()=>{
    const {hero,cues,enemy}=arena()
    const u=hero("maximus")
    u.health=u.maxHealth
    u.heal(1)
    expect(cues()).toEqual([])
    u.health-=1
    u.heal(1)
    u.takeDamage(u.maxHealth*10,enemy,"true")
    expect(cues()).toEqual(["heal","death"])
})

it("classifica todo o elenco e as formas sem consultar armadura",()=>{
    for(const name of [...CharacterRegistry.getAllRegistered(),...MonsterRegistry.names()]){
        expect(profiles.has(name),name).toBe(true)
        expect(!!profile({name}).weapon,name).toBe(!["saulo","dranho"].includes(name))
    }
    expect(profile({name:"helyna",druidForm:"human"}).weapon).toBe("bow")
    expect(profile({name:"cassio"})).toMatchObject({weapon:"crossbow",flight:true})
    expect(profile({name:"kirido_dual"})).toEqual(profile({name:"kirido"}))
    expect(profile({name:"helyna",druidForm:"cat"},"attacking2").weapon).toBe("bite")
    expect(profile({name:"helyna",druidForm:"bear"}).weapon).toBe("claw")
    expect(profile({name:"zombie"},"attacking2").weapon).toBe("bite")
    expect(profile({name:"zombie"},"attacking1").weapon).toBe("claw")
    expect(profile({name:"armored_skeleton"}).death).toBe("fallPlate")
    expect(profile({name:"slime"}).death).toBe("fallGel")
    expect(profile({name:"remulo"})).toMatchObject({weapon:"spirit",flight:true,death:"fallGel"})
})

it("separa preparação, execução e contato no quadro real, inclusive com interrupção",()=>{
    const {hero,enemy,cues,playAnimation}=arena()
    const u=hero("grok")
    const before=enemy.health
    u.startAttack()
    expect(cues()).toEqual(["ready-axe"])
    expect(enemy.health).toBe(before)
    playAnimation(u)
    expect(cues()).toEqual(["ready-axe","release-axe",expect.stringMatching(/^(hit|critical)-cut-flesh$/)])
    expect(enemy.health).toBeLessThan(before)
    u.startAttack()
    u.frozen=true
    playAnimation(u)
    expect(cues().slice(3)).toEqual(["ready-axe"])
})

it("separa cura recorrente, controle e dissipação natural de limpeza",()=>{
    const {hero,enemy,cues}=arena()
    const u=hero("chichi")
    u.health-=15
    const hot=new Hot({user:u,target:u,duration:100,value:4,valueType:"perTick",tickRate:25,abilityName:"test"})
    hot.start()
    hot.update(1)
    hot.expire()
    const root=new WoodlandBind(enemy,u,"root",100)
    root.start()
    root.update(root.duration)
    const web=new WoodlandBind(enemy,u,"web",100)
    web.start()
    web.expire()
    expect(cues()).toEqual(["pulse","root","fade","web"])
})

it("bolha confirma uma ruptura antes dos pulsos e Freud não duplica o contato",()=>{
    const {hero,enemy,cues,resolveProjectiles}=arena()
    const u=hero("lucio")
    u.landAttack()
    resolveProjectiles()
    for(const status of enemy.statusEffects) status.update(1000)
    expect(cues()).toEqual(["bubbleShot","bubblePop"])
    const knife=hero("freud")
    vi.spyOn(knife,"tryCrit").mockReturnValue(true)
    knife.landAttack()
    resolveProjectiles()
    expect(cues().slice(2)).toEqual(["psiThrow","psiCut","psiShield"])
})

it.each([true,false])("aguarda o quadro da vítima antes do contato; revelada=%s",revealed=>{
    const {hero,scene,enemy,play}=arena()
    const victim=hero("frank")
    enemy.visible=true
    victim.visible=false
    const replica=new AdventureCombatEvents(scene,{host:false} as AdventureSession,[enemy,victim],new Map(),vi.fn())
    const e={action:"action",index:0,victim:1,event:"arrowHit",world:2,seq:1,point:{x:0,y:0}}
    replica.revealAudio(1,new Set([enemy]))
    replica.receive(e)
    expect(play).not.toHaveBeenCalled()
    victim.visible=revealed
    replica.revealAudio(2,new Set(revealed?[enemy,victim]:[enemy]))
    victim.visible=true
    replica.revealAudio(3,new Set([enemy,victim]))
    replica.receive(e)
    expect(play).toHaveBeenCalledTimes(revealed?1:0)
    if(revealed) expect(play.mock.calls[0][4].victim).toBe(victim)
    replica.dispose()
})

it.each(["antes","depois","sem sprite"])("morte de invocação %s da remoção preserva mestre e visão",order=>{
    const {hero,scene,enemy,play}=arena()
    const owner=hero("dranho")
    owner.visible=enemy.visible=true
    const special=new AdventureA10Events(scene,[owner,enemy])
    if(order!=="sem sprite"){
        Object.assign(scene,{textures:{exists:()=>true,get:()=>({has:()=>true})}})
        special.apply({minions:[{id:"summon:1",owner:0,name:"skeleton",texture:"skeleton",frame:"idle",target:1,
            x:10,y:10,depth:0,hp:10,max:10,mana:0,scale:1,alpha:1}],beams:[],chains:[]})
        expect(special.minions.size).toBe(1)
    }
    const replica=new AdventureCombatEvents(scene,{host:false} as AdventureSession,[owner,enemy],new Map(),vi.fn(),()=>1,
        (id,index,terminal,current)=>special.summonAudible(id,index,terminal,current))
    const e={action:"action",event:"crumble",index:0,victim:0,world:2,seq:1,point:{x:10,y:10},summon:"summon:1",victimSummon:"summon:1"}
    replica.revealAudio(1,new Set([owner,enemy]))
    if(order!=="depois") replica.receive(e)
    special.apply({minions:[],beams:[],chains:[]})
    expect(special.minions.size).toBe(0)
    if(order!=="sem sprite") expect(special.summonAudible("summon:1",1,true,true)).toBe(false)
    expect(special.summonAudible("summon:99",0,true,false)).toBe(false)
    replica.revealAudio(2,new Set([owner,enemy]))
    replica.receive(e)
    replica.receive({...e,seq:2,victim:1})
    replica.receive({...e,seq:3,victimSummon:"summon:2"})
    replica.receive({...e,seq:4,event:"arrowHit"})
    vi.spyOn(scene.audioDirector!,"canHear").mockReturnValue(false)
    replica.receive({...e,seq:5})
    expect(play).toHaveBeenCalledOnce()
    replica.dispose()
})

it.each([
    {visible:true,delay:150,plays:1},
    {visible:false,delay:150,plays:0},
    {visible:true,delay:201,plays:0},
])("perda do quadro da morte: sprite visível=$visible, confirmação após $delay ms",({visible,delay,plays})=>{
    const {hero,scene,play}=arena()
    const owner=hero("zairon"), other=hero("frank")
    owner.visible=other.visible=true
    const actors=[owner,other]
    const special=new AdventureA10Events(scene,actors)
    const replica=new AdventureCombatEvents(scene,{host:false} as AdventureSession,actors,new Map(),vi.fn(),()=>1,
        special.summonAudible.bind(special))
    const clock=vi.spyOn(performance,"now").mockReturnValue(1000)
    try{
        Object.assign(scene,{textures:{exists:()=>true,get:()=>({has:()=>true})}})
        special.apply({minions:[{id:"summon:1",owner:0,name:"skeleton",texture:"skeleton",frame:"idle",target:-1,
            x:10,y:10,depth:0,hp:10,max:10,mana:0,scale:1,alpha:1}],beams:[],chains:[]})
        special.minions.get("summon:1")!.sprite.visible=visible
        replica.revealAudio(1,new Set(actors))
        special.apply({minions:[],beams:[],chains:[]})
        replica.revealAudio(3,new Set(actors))
        clock.mockReturnValue(1000+delay)
        const event={action:"action",event:"crumble",index:0,victim:0,world:2,seq:3,point:{x:10,y:10},summon:"summon:1",victimSummon:"summon:1"}
        replica.receive({...event,seq:1,index:1,victim:1})
        replica.receive({...event,seq:2,summon:"summon:2",victimSummon:"summon:2"})
        expect(play).not.toHaveBeenCalled()
        replica.receive(event)
        replica.receive(event)
        expect(play).toHaveBeenCalledTimes(plays)
    }finally{clock.mockRestore();replica.dispose();special.dispose()}
})

it("morte sem sprite que chega após o quadro seguinte respeita prazo, sequência e ressincronização",()=>{
    const {hero,scene,play}=arena()
    const owner=hero("zairon")
    owner.visible=true
    const special=new AdventureA10Events(scene,[owner])
    const replica=new AdventureCombatEvents(scene,{host:false} as AdventureSession,[owner],new Map(),vi.fn(),()=>1,
        special.summonAudible.bind(special))
    const clock=vi.spyOn(performance,"now").mockReturnValue(1000)
    const event={action:"action",event:"crumble",index:0,victim:0,world:2,seq:1,point:{x:10,y:10},summon:"summon:1",victimSummon:"summon:1"}
    try{
        replica.revealAudio(2,new Set([owner]))
        clock.mockReturnValue(1060)
        replica.revealAudio(3,new Set([owner]))
        replica.receive(event)
        replica.receive(event)
        expect(play).toHaveBeenCalledOnce()
        clock.mockReturnValue(1201)
        replica.revealAudio(3,new Set([owner]))
        replica.receive({...event,seq:2,summon:"summon:2",victimSummon:"summon:2"})
        replica.resetAudio(3)
        replica.revealAudio(4,new Set([owner]))
        replica.receive({...event,seq:3,world:3})
        expect(play).toHaveBeenCalledOnce()
    }finally{clock.mockRestore();replica.dispose()}
})

it.each([false,true])("quadro final confirma derrota com morte pendente e fragmentação ativa=%s",fragment=>{
    const {hero,scene}=arena()
    const local=hero("zairon")
    local.visible=fragment
    Object.defineProperty(scene,"isAdventureReplica",{value:true})
    Object.assign(scene,{game:{events:new EventEmitter()},events:new EventEmitter(),sound:{},
        cameras:{main:{midPoint:local,worldView:{width:800}}}})
    const director=new AudioDirector(scene,{hero:local,focus:()=>local,sees:()=>local.visible,isPartyHero:u=>u===local})
    const voices=new Set<Voice>()
    const start=vi.fn((voice:Voice)=>{voices.add(voice);return true})
    Object.assign(director,{mixer:{voices,ctx:{state:"running"},cache:{ready:()=>({}),get:async()=>({})},stop:vi.fn(),start}})
    scene.audioDirector=director
    const session={host:false,id:"guest"} as AdventureSession
    const participant={unit:local,encounter:{playerId:"guest"}} as unknown as Participant
    const sight={geo:{doors:[],applyDoors:vi.fn()}} as unknown as DungeonVisibility
    const defeat=vi.fn(()=>director.terminal([participant]))
    const replication=new AdventureReplication(session,scene,[participant],sight,vi.fn(),vi.fn(),vi.fn(),vi.fn(),defeat,
        {} as AdventureEconomyReplication)
    const clock=vi.spyOn(performance,"now").mockReturnValue(1000)
    try {
        Object.assign(replication,{ready:true})
        const death={action:"action",index:0,victim:0,event:"death",world:2,seq:2,point:{x:50,y:20}}
        if(fragment){
            Object.assign(local.texture,{has:()=>true})
            const actors=[[0,10,10,10,0,0,"idle",0,true,-1,true,0,"right",10,10,1]]
            session.onPacket!("host",{kind:"frame",data:{seq:1,full:false,actors,shots:[],doors:[]}} as never,true)
            replication.after(16)
            const crumble={...death,seq:1,event:"crumble",summon:"summon:1",victimSummon:"summon:1"}
            session.onPacket!("host",{kind:"combat",data:crumble} as never,false)
            expect(start.mock.calls[0][0].key).toBe("crumble")
            local.visible=false
            clock.mockReturnValue(1150)
        }
        session.onPacket!("host",{kind:"combat",data:death} as never,false)
        expect(start).toHaveBeenCalledTimes(Number(fragment))
        const data={seq:2,full:true,end:true,halt:false,actors:[],shots:[],doors:[]}
        session.onPacket!("host",{kind:"frame",data} as never,false)
        session.onPacket!("host",{kind:"combat",data:{...death,seq:3}} as never,false)
        expect(defeat).toHaveBeenCalledOnce()
        expect(start).toHaveBeenCalledTimes(Number(fragment)+1)
        expect([...voices].filter(v=>v.result).map(v=>v.key)).toEqual(["gameOver"])
    } finally { clock.mockRestore(); replication.dispose(); director.dispose() }
})

it("o resultado da réplica reaproveita a morte do herói que o quadro final encontra tocando",()=>{
    const {hero,scene}=arena()
    const local=hero("zairon")
    Object.defineProperty(scene,"isAdventureReplica",{value:true})
    Object.assign(scene,{game:{events:new EventEmitter()},events:new EventEmitter(),sound:{},
        cameras:{main:{midPoint:local,worldView:{width:800}}}})
    const director=new AudioDirector(scene,{hero:local,focus:()=>local,sees:()=>true,isPartyHero:u=>u===local})
    const voices=new Set<Voice>()
    const start=vi.fn((voice:Voice)=>{voices.add(voice);return true})
    Object.assign(director,{mixer:{voices,ctx:{state:"running"},cache:{ready:()=>({})},stop:vi.fn(),start}})
    try {
        director.play("death",local,local)
        director.resetRemoteAudio(true)
        director.terminal([{unit:local}])
        expect(start).toHaveBeenCalledOnce()
        expect([...voices].map(v=>[v.key,v.result])).toEqual([["death",true]])
    } finally { director.dispose() }
})

it("AdventureReplication entrega contato do esqueleto de Zairon recrutado só com o mestre registrado",()=>{
    const {hero,scene,enemy,play}=arena()
    const local=hero("frank"), recruit=hero("zairon")
    const session={host:false,id:"guest"} as AdventureSession
    const participant={unit:local,encounter:{playerId:"guest"}} as unknown as Participant
    const formation={npc:new Map([[1,{unit:recruit,ai:{}}]]),register:vi.fn()}
    const sight={geo:{doors:[],applyDoors:vi.fn()}} as unknown as DungeonVisibility
    const replication=new AdventureReplication(session,scene,[participant],sight,vi.fn(),vi.fn(),vi.fn(),vi.fn(),vi.fn(),
        {formation} as unknown as AdventureEconomyReplication)
    try{
        Object.assign(replication,{ready:true})
        formation.register(1,recruit)
        Object.assign(scene,{textures:{exists:()=>true,get:()=>({has:()=>true})}})
        for(const u of [recruit,enemy]){
            u.visible=true
            Object.assign(u.texture,{has:()=>true})
        }
        const owner=1+scene.enemyTeam.getChildren().length+1
        const actors=[owner,1].map(i=>[i,10,10,10,0,0,"idle",0,true,-1,false,0,"right",10,10,1])
        const minion={id:"summon:1",owner,name:"skeleton",texture:"skeleton",frame:"idle",target:1,
            x:10,y:10,depth:0,hp:10,max:10,mana:0,scale:1,alpha:1}
        const data={seq:2,full:false,actors,shots:[],doors:[],special:{minions:[minion],beams:[],chains:[]}}
        session.onPacket!("host",{kind:"frame",data} as never,true)
        replication.after(16)
        const contact={action:"action",event:"hit-cut-flesh",index:owner,victim:1,world:2,seq:1,point:{x:10,y:10},summon:minion.id}
        session.onPacket!("host",{kind:"combat",data:contact} as never,false)
        expect(play).toHaveBeenCalledOnce()
        expect(play.mock.calls[0][2]).toBe(recruit)
        expect(play.mock.calls[0][4].victim).toBe(enemy)
        const step={...contact,seq:2,event:"stepBone",victim:undefined}
        session.onPacket!("host",{kind:"combat",data:step} as never,false)
        const sprite=play.mock.calls[1][4].summon
        expect(sprite).toBeDefined()
        expect(sprite).not.toBe(recruit)
        const removed=vi.fn()
        sprite.once("destroy",removed)
        formation.npc.clear()
        session.onPacket!("host",{kind:"combat",data:{...contact,seq:3}} as never,false)
        expect(play).toHaveBeenCalledTimes(2)
        const next={...data,seq:3,special:{...data.special,minions:[]}}
        session.onPacket!("host",{kind:"frame",data:next} as never,true)
        expect(removed).toHaveBeenCalledOnce()
        expect(recruit.active && recruit.visible).toBe(true)
        const resetRemoteAudio=vi.fn()
        Object.assign(scene.audioDirector!,{resetRemoteAudio})
        session.onPacket!("host",{kind:"frame",data:{...next,seq:4,full:true,end:true,halt:false}} as never,false)
        expect(resetRemoteAudio).toHaveBeenCalledWith(true)
    }finally{replication.dispose()}
})

it("invocação exige sprite observado do mesmo dono e vítima válida na réplica",()=>{
    const {hero,enemy,scene,play}=arena()
    const u=hero("dranho")
    enemy.visible=u.visible=true
    const visible=vi.fn((id:string,owner:number)=>id==="summon:1" && owner===0)
    const replica=new AdventureCombatEvents(scene,{host:false} as AdventureSession,[u,enemy],new Map(),vi.fn(),()=>1,visible)
    const event={action:"action",event:"hit-cut-flesh",index:0,world:2,seq:1,point:{x:enemy.x,y:enemy.y},victim:1,summon:"summon:1",occurrence:9}
    replica.revealAudio(2,new Set([u,enemy]))
    replica.receive(event)
    replica.receive(event)
    replica.receive({...event,seq:2,summon:"summon:2"})
    replica.receive({...event,seq:3,victim:99})
    replica.receive({...event,seq:4,occurrence:NaN})
    expect(play).toHaveBeenCalledExactlyOnceWith(event.event,event.point,u,false,{victim:enemy,occurrence:9})
    replica.dispose()
})

it("Vania solta pela besta e confirma um contato por virote, inclusive o de prata",()=>{
    const {hero,cues,resolveProjectiles}=arena()
    const u=hero("vania")
    Object.assign(u,{anims:{currentAnim:{key:"vania-attacking1-right"}}})
    for(let shot=0;shot<3;shot++){
        u.landAttack()
        expect(cues().at(-1)).toBe(shot===2?"silverShot":"release-crossbow")
        resolveProjectiles()
        expect(cues().at(-1)).toMatch(shot===2?/^silverHit$/:/^(critical|hit)-pierce-flesh$/)
    }
    expect(cues()).toHaveLength(6)
})

it("só uma morte por vida e outra depois de reviver",()=>{
    const {hero,enemy,cues}=arena()
    const u=hero("maximus")
    hero("chichi")
    u.takeDamage(u.health+1,enemy,"true")
    u.revive()
    u.takeDamage(u.health+1,enemy,"true")
    expect(cues().filter(k=>k==="death")).toHaveLength(2)
})

it("distingue bloqueio, proteção parcial, crítico e roubo de vida na resolução real",()=>{
    const {hero,enemy,cues}=arena()
    const u=hero("grok")
    enemy.armor=100
    u.armorPenetration=0
    enemy.takeDamage(10,u,"normal",false,true,"Attack","basic-attack")
    enemy.armor=0
    enemy.shield=2
    const before=enemy.health
    enemy.takeDamage(10,u,"true",true,true,"Attack","basic-attack")
    expect(enemy.shield).toBe(0)
    expect(enemy.health).toBe(before-8)
    u.lifesteal=10
    u.health-=10
    enemy.takeDamage(10,u,"true",true,true,"Attack","basic-attack")
    expect(cues()).toEqual(["block","breach","critical-cut-flesh","drain"])
})

it("projétil rejeitado durante proteção não antecipa contato",()=>{
    const {hero,enemy,cues,resolveProjectiles}=arena()
    const u=hero("laherce")
    u.landAttack()
    vi.spyOn(enemy,"isInvulnerable","get").mockReturnValue(true)
    const before=enemy.health
    resolveProjectiles()
    expect(enemy.health).toBe(before)
    expect(cues()).toEqual(["arrow"])
})

it.each([false,true])("só conta esquiva ao sair da área anunciada, aviso próprio %s",(specialized)=>{
    const {hero,enemy,cues}=arena()
    const u=hero("frank")
    const strike={kind:0,shape:"circles" as const,angle:0,points:[{x:enemy.x,y:enemy.y}],origin:u,length:0,radius:20,duration:500,remaining:500}
    announce(u,strike,[enemy],specialized)
    enemy.x+=100
    const roll=vi.fn(()=>({value:1,crit:false}))
    const policy={type:"normal" as const,roll,accepts:()=>true}
    applyStrikeImpact(u,strike,[enemy],policy)
    applyStrikeImpact(u,strike,[enemy],policy)
    expect(roll).not.toHaveBeenCalled()
    expect(cues()).toEqual(specialized?["evade"]:["ready-fist","evade"])
})

it("restaura uma flecha sem um novo disparo", () => {
    const { hero, cues, scene } = arena()
    const saved = new Arrow(scene, 0, 0, hero("laherce"))
    saved.resumeFlight(0, 0, 0)
    expect(cues()).toEqual([])
    saved.destroy()
})

it("protege a camada compartilhada de gelo e emite uma descarga por corrente", () => {
    const { hero, cues, enemy, scene, addEnemy } = arena()
    const jadis = hero("jadis")
    const first = new Freeze(enemy, jadis, 100)
    const last = new Freeze(enemy, jadis, 200)
    first.start()
    last.start()
    first.expire()
    expect(cues()).toEqual(["freeze"])
    last.update(last.duration)
    addEnemy(MonsterRegistry.create("zombie", scene), 65, 20)
    ChainLightning.strike(hero("statikk"), enemy, { limit: 2, ratio: 0.5, source: "chain", damage: 1 })
    expect(cues()).toEqual(["freeze", "shatter", "lightning","sparkJump"])
})

it("toca o disparo já visível mesmo perdendo os próximos quadros de estado", () => {
    const { scene, enemy, play } = arena()
    const replica = new AdventureCombatEvents(scene, { host: false } as AdventureSession, [enemy], new Map(), vi.fn())
    const event = { action: "action", event: "arrow", index: 0, seq: 1, world: 2, point: { x: 50, y: 20 } }
    const clock = vi.spyOn(performance, "now").mockReturnValue(0)
    try {
        enemy.visible = true
        const observed = new Set([enemy])
        replica.revealAudio(1, observed)
        replica.receive(event)
        expect(play).toHaveBeenCalledOnce()
        replica.receive(event)
        clock.mockReturnValue(1000)
        replica.revealAudio(8, observed)
        expect(play).toHaveBeenCalledOnce()

        const sight = vi.spyOn(scene.audioDirector!, "canHear").mockReturnValue(false)
        replica.receive({ ...event, seq: 2, world: 9 })
        expect(sight).toHaveBeenCalledWith(enemy, event.point, event.event)
        expect(play).toHaveBeenCalledOnce()
        sight.mockReturnValue(true)
        replica.revealAudio(9, observed)
        expect(play).toHaveBeenCalledTimes(2)
    } finally {
        clock.mockRestore()
        replica.dispose()
    }
})

it("a réplica rejeita duplicatas, eventos ocultos e coordenadas inválidas", () => {
    const { scene, enemy, play } = arena()
    const replica = new AdventureCombatEvents(scene, { host: false } as AdventureSession, [enemy], new Map(), vi.fn())
    const event = { action: "action", event: "arrow", volley: true, index: 0, seq: 1, world: 2, point: { x: 50, y: 20 } }
    enemy.visible = false
    replica.receive(event)
    replica.receive(event)
    replica.revealAudio(1, new Set())
    expect(play).not.toHaveBeenCalled()
    enemy.visible = true
    replica.revealAudio(2, new Set([enemy]))
    enemy.visible = false
    replica.receive({ ...event, seq: 2, world: 3 })
    replica.revealAudio(3, new Set())
    enemy.visible = true
    replica.receive({ ...event, seq: 3, point: { x: NaN, y: 0 } })
    replica.receive({ ...event, seq: 4, event: "gold" })
    enemy.visible = false
    replica.receive({...event, seq:5, world:4})
    replica.resetAudio(4)
    enemy.visible = true
    replica.revealAudio(4, new Set([enemy]))
    const clock = vi.spyOn(performance, "now").mockReturnValue(0)
    enemy.visible = false
    replica.receive({...event, seq:6, world:5})
    clock.mockReturnValue(1000)
    enemy.visible = true
    replica.revealAudio(5, new Set([enemy]))
    clock.mockRestore()
    expect(play).toHaveBeenCalledExactlyOnceWith("arrow", event.point, enemy, true, {victim:undefined})
    replica.receive({...event,seq:7,world:6,event:"arrowHit",victim:0})
    replica.revealAudio(6,new Set([enemy]))
    expect(play).toHaveBeenLastCalledWith("arrowHit",event.point,enemy,false,{victim:enemy})
    replica.dispose()
})

it("ouro acumulado e dividido só toca em recibo incremental novo",()=>{
    expect(collectedGold({revision:2,share:1},1)).toBe(true)
    expect(collectedGold({revision:2,share:0,pooled:true},1)).toBe(true)
    expect(collectedGold({revision:2,share:0,pooled:true},2)).toBe(false)
    expect(collectedGold({revision:2},1)).toBe(false)
    expect(collectedGold({revision:2,share:1,full:true},1)).toBe(false)
})

it("a disputa de baú concede somente um recibo", () => {
    const loot = new AdventureLoot({ size: "medium", floor: 1, seed: 42, theme: "dark-dungeon" }, ItemRegistry)
    const economy = new AdventureEconomy(loot, new Map([["chest", "treasure"]]), ["a", "b"])
    const access = { position: { x: 0, y: 0 }, near: () => true, place: () => ({ x: 0, y: 0 }) }
    const receipts = [{}, {}]
    for (const [i, id] of ["a", "b"].entries()) economy.run(id, 1, { op: "use", id: "chest" }, access, receipts[i])
    expect(receipts).toEqual([{ openedChest: true }, {}])
})
