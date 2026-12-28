import { it, expect, vi } from "vitest"
const runtime = await vi.hoisted(async () => {
    const { createPhaserRuntimeStub } = await import("../support/phaserRuntimeStub")
    return Object.assign(globalThis, { Phaser: createPhaserRuntimeStub() }).Phaser
})
vi.mock("phaser",()=>new Proxy({__esModule:true},{
    get:(o,k)=>k==="default"?runtime:k in o?Reflect.get(o,k):Reflect.get(runtime,k),has:()=>true,
}))
import { createCombatArena } from "../support/combatArena"
import { CharacterRegistry } from "../../src/game/creature/CharacterRegistry"
import { MonsterRegistry } from "../../src/game/creature/monsters/MonsterRegistry"
import { towerMonsters } from "../../src/game/creature/monsters/MonsterRoster"
import { bestiary } from "../../src/game/systems/Audio/BestiaryAudio"
import { bestiarySounds } from "../../src/game/systems/Audio/BestiaryAudioCatalog"
import { profile } from "../../src/game/systems/Audio/CombatAudioProfiles"
import { SkeletonCryomancer } from "../../src/game/creature/monsters/SkeletonCryomancer"
import { SkeletonDrainer } from "../../src/game/creature/monsters/SkeletonDrainer"
import { SkeletonPyromancer } from "../../src/game/creature/monsters/SkeletonPyromancer"
import { Summon } from "../../src/game/systems/Summon"
import { Deathbolt } from "../../src/game/objects/Projectile/Deathbolt"
import { IceShard } from "../../src/game/objects/Projectile/IceShard"
import { ExplosivePumpkinFx } from "../../src/game/fx/ExplosivePumpkinFx"
import { Dot } from "../../src/game/objects/StatusEffect/Dot"
import { SkeletonAssassin } from "../../src/game/creature/monsters/SkeletonAssassin"

function arena(name:string){
    const world=createCombatArena()
    const {scene}=world
    const emit=vi.fn(),cancelCue=vi.fn()
    Object.assign(scene,{audioDirector:{emit,cancelCue}})
    const unit=world.addEnemy(MonsterRegistry.create(name,scene),50,20)
    const hero=world.addPlayer(CharacterRegistry.create("frank",scene,"hero"),80,20)
    hero.health=100000
    unit.target=hero
    return {...world,unit,hero,emit,cancelCue,cues:()=>emit.mock.calls.map(([k])=>k)}
}

it("cobre o catálogo original, sem famílias órfãs",()=>{
    const names=[...bestiary.keys()].sort()
    expect(names).toEqual([...towerMonsters].sort())
    expect(names).toEqual(MonsterRegistry.normalDefinitions().map(d=>d.name).sort())
    const used=new Set<string>()
    for(const [name,s] of bestiary){
        expect(profile({name}).death).toBe(s.death)
        for(const k of [s.step,s.attack,s.death,...s.effects]) if(k) used.add(k)
    }
    expect(Object.keys(bestiarySounds).filter(k=>!used.has(k))).toEqual([])
})

it.each([["skeleton_archer","boneBow"],["skeleton_drainer","darkBolt"],["skeleton_necromancer","darkBolt"],
    ["skeleton_cryomancer","iceCast"],["skeleton_pyromancer","emberBolt"],["demonic","hellBolt"]])(
    "%s lança uma única vez e não antecipa contato",(name,key)=>{
        const {unit,cues,resolveProjectiles}=arena(name)
        unit.landAttack()
        expect(cues()).toEqual([key])
        resolveProjectiles()
        expect(cues().filter(k=>k===key)).toHaveLength(1)
    })

it("separa disparo perfurante e colisão, mantendo defesa",()=>{
    const {unit,hero,cues,resolveProjectiles}=arena("skeleton_archer")
    unit.castAbility()
    expect(cues()).toEqual(["piercingShot"])
    resolveProjectiles()
    expect(cues()).toEqual(["piercingShot","piercingHit"])
    hero.shield=100000
    unit.castAbility()
    resolveProjectiles()
    expect(cues().at(-1)).toBe("absorb")
})

it.each([["skeleton","boneSlam"],["armored_skeleton","plateWard"],["zombie","rotBite"]])(
    "confirma a habilidade de %s",(name,key)=>{
        const {unit,cues}=arena(name)
        unit.castAbility()
        expect(cues().filter(k=>k===key)).toHaveLength(1)
    })

it("separa Ooze Bloom, divisão e morte",()=>{
    const {unit,hero,cues}=arena("slime")
    unit.castAbility()
    expect(cues().filter(k=>k==="gelSplit")).toHaveLength(1)
    expect(cues()).toContain("gelBloom")
    expect(cues()).not.toContain("fallGel")
    const second=arena("slime")
    second.unit.takeDamage(second.unit.health*2,second.hero,"true")
    expect(second.cues()).toEqual(["fallGel"])
    expect(hero.active).toBe(true)
})

it("invoca após o posicionamento; retomar não repete o ritual",()=>{
    const {unit,cues,emit}=arena("skeleton_necromancer")
    const raised=Summon.summon("skeleton",unit)!
    expect(emit.mock.calls[0].slice(0,3)).toEqual(["raiseBones",raised,unit])
    Summon.summon("skeleton",unit,{},raised)
    expect(cues()).toEqual(["raiseBones"])
})

it("retoma os projéteis sem lançamento ou novo deslocamento",()=>{
    for(const [name,Shot] of [["skeleton_necromancer",Deathbolt],["skeleton_cryomancer",IceShard]] as const){
        const {unit,scene,cues}=arena(name)
        const shot=new Shot(scene,35,55,unit)
        shot.resumeFlight(0,35,55)
        expect([shot.x,shot.y]).toEqual([35,55])
        expect(cues()).toEqual([])
    }
})

it("avisa no centro e rompe mesmo sem vítimas; restauração e cancelamento são silenciosos",()=>{
    const {unit,hero,cues,emit,cancelCue}=arena("skeleton_cryomancer")
    const b=(unit as SkeletonCryomancer).blizzard
    expect(b.canStart()).toBe(true)
    b.cast()
    const saved={...b.warning!}
    expect(emit.mock.calls[0][1]).toEqual(saved.points[0])
    unit.emit("frozen")
    expect(cancelCue).toHaveBeenCalledWith(emit.mock.calls[0][5])
    b.tick(saved.duration)
    expect(cues()).toEqual(["snowWarning"])
    b.resume(saved)
    hero.teleportTo(2000,2000)
    b.tick(saved.duration+1)
    expect(cues()).toEqual(["snowWarning","snowBlast"])
})

it("liga e interrompe o canal pelo vínculo próprio",()=>{
    const {unit,hero,emit,cancelCue}=arena("skeleton_drainer")
    const drainer=unit as SkeletonDrainer
    drainer.beginDrain(hero)
    expect(emit.mock.calls[0][0]).toBe("soulLink")
    const dot=[...hero.statusEffects].find(s=>s instanceof Dot)!
    unit.health=unit.maxHealth/2
    dot.update(1)
    expect(emit.mock.calls.map(c=>c[0])).toEqual(["soulLink","soulSip","soulReturn"])
    expect(new Set(emit.mock.calls.map(c=>c[5])).size).toBe(1)
    unit.emit("frozen")
    expect(cancelCue).toHaveBeenCalledWith(emit.mock.calls[0][5])
    expect(dot.isActive).toBe(false)
    drainer.beginDrain(hero,dot)
    expect(emit.mock.calls.filter(c=>c[0]==="soulLink")).toHaveLength(1)
})

it.each(["died","destroy"])("interrompe o som do vínculo quando o conjurador emite %s",event=>{
    const {unit,hero,emit,cancelCue}=arena("skeleton_drainer")
    ;(unit as SkeletonDrainer).beginDrain(hero)
    unit.emit(event)
    expect(cancelCue).toHaveBeenCalledWith(emit.mock.calls[0][5])
})

it("planta uma vez e não reacende o pavio salvo nem com tempo zero",()=>{
    const {unit,cues}=arena("skeleton_pyromancer")
    const pyro=unit as SkeletonPyromancer
    pyro.plant(35,55)
    pyro.plant(35,55,0)
    expect(cues()).toEqual(["pumpkinFuse"])
})

it("a detonação pertence à abóbora; contatos compartilham uma ocorrência",()=>{
    const {scene,unit,addPlayer,cues,emit}=arena("skeleton_pyromancer")
    const effects:ExplosivePumpkinFx[]=[]
    Object.assign(scene,{perRoundFx:{add:(fx:ExplosivePumpkinFx)=>effects.push(fx)}})
    addPlayer(CharacterRegistry.create("grok",scene,"second"),70,20)
    const pyro=unit as SkeletonPyromancer
    pyro.plant(65,20)
    const pumpkin=effects.find(u=>u instanceof ExplosivePumpkinFx)!
    pumpkin.onExplode()
    const hits=emit.mock.calls.filter(c=>c[0]==="fireHit")
    expect(hits).toHaveLength(2)
    expect(hits[0][5]).toBeGreaterThan(0)
    expect(hits[1][5]).toBe(hits[0][5])
    expect(cues().filter(k=>k==="pumpkinBlast")).toHaveLength(1)
    pyro.plant(3000,3000)
    effects.at(-1)!.onExplode()
    expect(cues().filter(k=>k==="pumpkinBlast")).toHaveLength(2)
    expect(cues().filter(k=>k==="fireHit")).toHaveLength(2)
})

it("Shadow Strike só corta na chegada",()=>{
    const {unit,hero,cues}=arena("skeleton_assassin")
    const assassin=unit as SkeletonAssassin
    const dash=vi.spyOn(assassin,"dashTo")
    assassin.castAbility()
    expect(cues()).toEqual(["shadeDash"])
    expect(dash).toHaveBeenCalledOnce()
    assassin.arrive(hero)
    expect(cues()).toEqual(["shadeDash","shadeHit"])
})

it("o congelamento descarta o restante da rajada, preservando a bola que saiu",()=>{
    const {unit,cues,frame,resolveProjectiles}=arena("demonic")
    const schedule=vi.spyOn(unit.scene,"scheduleRoundCall")
    unit.castAbility()
    const times=schedule.mock.calls.map(c=>c[0])
    frame(Math.min(...times))
    unit.emit("frozen")
    frame(Math.max(...times))
    resolveProjectiles()
    expect(cues().filter(k=>k==="hellVolley")).toHaveLength(1)
    expect(cues()).toContain("fireHit")
})
