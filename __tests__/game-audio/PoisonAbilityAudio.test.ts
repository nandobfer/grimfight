import { it, expect, vi, afterEach } from "vitest"
import {EventEmitter} from "node:events"
import {poisonNovaBubbleCount} from "../../src/game/creature/classes/Lucio"
const runtime = await vi.hoisted(async () => {
    const { createPhaserRuntimeStub } = await import("../support/phaserRuntimeStub")
    const Phaser=createPhaserRuntimeStub()
    Object.assign(Phaser.Math,{Easing:{Quadratic:{Out:(t:number)=>t*(2-t)}}})
    return Object.assign(globalThis, { Phaser }).Phaser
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
import { EventBus } from "../../src/game/tools/EventBus"
import { MARICURI_BIG_FLASK_FLIGHT_MS as flight,MARICURI_BIG_FLASK_PRIME_MS as prime } from "../../src/game/creature/classes/MaricuriAlchemy"
import { NALA_SERPENT_COUNT } from "../../src/game/creature/classes/NalaSerpents"
import type { Saulo } from "../../src/game/creature/classes/Saulo"
import type { Maricuri } from "../../src/game/creature/classes/Maricuri"
import { fixture,settle } from "../support/audioFixture"
import { MARICURI_BIG_FLASK_CLOUD_TICK_RATE_MS as pulse, MARICURI_SMALL_FLASK_RADIUS as radius,
    MARICURI_FLASK_DOT_TICK_RATE_MS as tick } from "../../src/game/creature/classes/MaricuriAlchemy"

afterEach(()=>{ EventBus.emit("gamestate","idle"); vi.unstubAllGlobals() })

function arena() {
    const world = createCombatArena()
    const { scene } = world
    const emit = vi.fn(),
        play = vi.fn()
    Object.assign(scene, { events:new EventEmitter(),combatClock:undefined,audioDirector: { emit, play, canHear: () => true } })
    const enemy = world.addEnemy(MonsterRegistry.create("zombie", scene), 50, 20)
    enemy.health = 100000
    const hero = (name: string) => {
        const u = world.addPlayer(CharacterRegistry.create(name, scene, name))
        u.target = enemy
        return u
    }
    return { ...world, hero, enemy, emit, play, cues: () => emit.mock.calls.map(([k]) => k) }
}

it("só catalisa veneno ativo e não repete a aplicação nos pulsos",()=>{
    const {hero,enemy,cues}=arena()
    const liz=hero("lizwan")
    expect(liz.castAbility()).toBe(false)
    liz.landAttack()
    liz.castAbility()
    for(const s of enemy.statusEffects) s.update(s.duration)
    expect(liz.castAbility()).toBe(false)
    expect(cues().filter(k=>["venom","catalysis"].includes(k))).toEqual(["venom","catalysis"])
})

it.each([true,false])("frasco grande=%s acompanha as fases sem exigir vítima no chão",large=>{
    const {hero,enemy,scene,cues,emit}=arena()
    const m=hero("maricuri")
    if(large) m.castAbility()
    else m.landAttack()
    const key=large?"alchemy":"flask"
    expect(cues()).toEqual([key+"Shot"])
    expect(emit.mock.calls[0][4]).toBe(enemy)
    enemy.active=false
    scene.events.emit("update",flight,flight)
    scene.events.emit("update",flight+prime,prime)
    scene.events.emit("update",flight+prime+1,1)
    expect(cues()).toEqual([key+"Shot",key+"Prime",key+"Burst"])
    expect(new Set(emit.mock.calls.map(c=>c[5])).size).toBe(1)
})

it("cancelamento invalida o carregamento e impede a detonação",()=>{
    const {hero,scene,cues,emit}=arena()
    const m=hero("maricuri")
    m.landAttack()
    const valid=emit.mock.calls[0][7]
    expect(valid()).toBe(true)
    m.refreshStats()
    scene.events.emit("update",flight+prime,flight+prime)
    expect(valid()).toBe(false)
    expect(cues()).toEqual(["flaskShot"])
})

it("barreira antecipa a preparação; restauração só emite a ruptura futura",()=>{
    const {hero,scene,emit,cues}=arena()
    const m=hero("maricuri") as Maricuri
    Object.assign(m,{control:{clearLine:()=>true}})
    m.landAttack()
    Object.assign(m.control!,{clearLine:()=>false})
    scene.events.emit("update",1,1)
    expect(cues()).toEqual(["flaskShot","flaskPrime"])
    const point=emit.mock.calls[1][1]
    const save=m.alchemy()
    m.refreshStats()
    emit.mockClear()
    m.resumeAlchemy(save)
    expect(cues()).toEqual([])
    scene.events.emit("update",prime,prime)
    expect(cues()).toEqual(["flaskBurst"])
    expect(emit.mock.calls[0][1]).toEqual(point)
})

it.each([true,false])("cancelar o frasco interrompe o armamento, já iniciado=%s",async started=>{
    const {hero,scene,enemy}=arena()
    const m=hero("maricuri")
    const {director,sources}=fixture()
    scene.audioDirector=director
    Object.assign(m,{control:{clearLine:()=>true}})
    Object.assign(enemy,{randomPointAround:()=>({x:enemy.x,y:enemy.y})})
    try{
        m.landAttack()
        await settle()
        scene.events.emit("update",flight,flight)
        if(started) await settle()
        const priming=()=>[...director.mixer!.voices].some(v=>v.key==="flaskPrime")
        expect(priming()).toBe(started)
        const count=sources.length
        m.refreshStats()
        scene.events.emit("update",flight+prime,prime)
        await settle()
        expect(priming()).toBe(false)
        expect(sources).toHaveLength(count)
        if(started) expect(sources.at(-1)!.stop).toHaveBeenCalledOnce()
    }finally{director.dispose()}
})

it("duas nuvens reais aplicam veneno na área e compartilham uma voz sem repetir nos pulsos",async()=>{
    const {hero,scene,enemy,addEnemy}=arena()
    const m=hero("maricuri") as Maricuri
    const outside=addEnemy(MonsterRegistry.create("zombie",scene),enemy.x+radius*2,enemy.y)
    const health=outside.health
    const {director,events,sources}=fixture()
    scene.audioDirector=director
    Object.assign(m,{control:{clearLine:()=>true}})
    Object.assign(enemy,{randomPointAround:()=>({x:enemy.x,y:enemy.y})})
    try{
        m.landAttack()
        m.landAttack()
        scene.events.emit("update",flight,flight)
        scene.events.emit("update",flight+prime,prime)
        events.emit("postupdate")
        await settle()
        expect(m.alchemy().clouds).toHaveLength(2)
        const gases=()=>[...director.mixer!.voices].filter(v=>v.key==="acidGas")
        expect(gases()).toHaveLength(1)
        const count=sources.length
        for(let i=1;i<=2;i++){
            const before=enemy.health
            scene.events.emit("update",flight+prime+i*pulse,pulse)
            for(const unit of [enemy,outside]) for(const status of unit.statusEffects) status.update(tick)
            events.emit("postupdate")
            await settle()
            expect(enemy.health).toBeLessThan(before)
            expect(outside.health).toBe(health)
            expect(outside.statusEffects.size).toBe(0)
            expect(gases()).toHaveLength(1)
            expect(sources).toHaveLength(count)
        }
    }finally{director.dispose()}
})

it("uma Nova por execução; dano e pulsos independem do áudio",()=>{
    const run=(enabled:boolean)=>{
        const {hero,scene,enemy,emit,resolveProjectiles}=arena()
        const u=hero("lucio")
        const limit=EventBus.getMaxListeners()
        EventBus.setMaxListeners(limit+poisonNovaBubbleCount)
        scene.events.setMaxListeners(limit+2*poisonNovaBubbleCount)
        enemy.setMaxListeners(limit+poisonNovaBubbleCount)
        if(!enabled) scene.audioDirector=undefined
        const draws=vi.spyOn(Phaser.Math,"FloatBetween")
        const baseline=EventBus.listenerCount("gamestate")
        try{
            u.castAbility()
            resolveProjectiles()
        }finally{
            EventBus.setMaxListeners(limit)
        }
        const count=enemy.statusEffects.size
        const before=enemy.health
        for(const status of enemy.statusEffects) status.update(status.duration)
        if(enabled){
            expect(emit.mock.calls.filter(c=>c[0]==="novaCast")).toHaveLength(1)
            expect(emit.mock.calls.some(c=>c[0]==="bubbleShot")).toBe(false)
            expect(new Set(emit.mock.calls.map(c=>c[5])).size).toBe(1)
        }
        expect(count).toBe(poisonNovaBubbleCount)
        expect(enemy.health).toBeLessThan(before)
        // Contact bursts still own their round listener until animation end or round disposal.
        EventBus.emit("gamestate","idle")
        expect(EventBus.listenerCount("gamestate")).toBe(baseline)
        const rng=draws.mock.calls.length
        draws.mockRestore()
        return {count,damage:before-enemy.health,rng}
    }
    expect(run(true)).toEqual(run(false))
})

it("serpentes compartilham a salva, cada contato usa o centro físico e a vítima",()=>{
    const {hero,enemy,enemyTeam,overlaps,emit}=arena()
    const nala=hero("nala")
    enemy.setMaxListeners(enemy.getMaxListeners()+2*NALA_SERPENT_COUNT)
    const baseline=EventBus.listenerCount("gamestate")
    const limit=EventBus.getMaxListeners()
    EventBus.setMaxListeners(limit+2*NALA_SERPENT_COUNT)
    try{
        for(let i=0;i<2;i++){
            nala.castAbility()
            for(const o of overlaps.filter(o=>!o.destroyed&&o.group===enemyTeam)){
                Object.assign(o.projectile,{body:{center:{x:74,y:63}}})
                o.callback(o.projectile,enemy)
            }
        }
    }finally{
        EventBus.emit("gamestate","idle")
        EventBus.setMaxListeners(limit)
    }
    expect(EventBus.listenerCount("gamestate")).toBe(baseline)
    const casts=emit.mock.calls.filter(c=>c[0]==="snakeCast")
    const bites=emit.mock.calls.filter(c=>c[0]==="snakeBite")
    expect(casts).toHaveLength(2)
    expect(casts[0][5]).not.toBe(casts[1][5])
    for(const c of casts) expect(bites.filter(b=>b[5]===c[5])).toHaveLength(NALA_SERPENT_COUNT)
    expect(bites[0][1]).toEqual({x:74,y:63})
    expect(bites[0][4]).toBe(enemy)
})

it("a eclosão não anuncia o ovo extra",()=>{
    const {hero,cues}=arena()
    const ant=hero("antonio")
    ant.landAttack()
    ant.castAbility()
    expect(cues().filter(k=>k==="eggPlant"||k==="hatch")).toEqual(["eggPlant","hatch"])
})

it("Saulo restaura nuvens silenciosamente e pode renovar a pressão",()=>{
    const {hero,cues}=arena()
    const s=hero("saulo") as Saulo
    s.restoreGas({...s.gasState(),clouds:[{x:0,y:0,age:1}]})
    expect(cues()).toEqual([])
    s.castAbility()
    s.castAbility()
    expect(cues().filter(k=>k==="overdrive")).toHaveLength(2)
})
