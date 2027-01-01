import { expect, it, vi } from "vitest"
const runtime = await vi.hoisted(async () => {
    const { createPhaserRuntimeStub } = await import("../support/phaserRuntimeStub")
    return Object.assign(globalThis, { Phaser: createPhaserRuntimeStub() }).Phaser
})
vi.mock(
    "phaser",
    () =>
        new Proxy(
            { __esModule: true },
            { get: (o, k) => (k === "default" ? runtime : k in o ? Reflect.get(o, k) : Reflect.get(runtime, k)), has: () => true },
        ),
)
import { setup } from '../support/cassioArena'
import { TraitsRegistry } from "../../src/game/systems/Traits/TraitsRegistry"
import { Lalatina } from "../../src/game/creature/classes/Lalatina"
import { SmiteAura } from "../../src/game/systems/Aura/SmiteAura"
import { rites } from "../../src/game/creature/classes/LastRites"
import { AssassinTrait } from "../../src/game/systems/Traits/AssassinTrait"
it.each([false,true])("attributes extra damage only to Assassin on wounded targets (wounded=%s)",wounded=>{
    const {u,t,charge,frame}=setup()
    const trait=TraitsRegistry.create("Assassin") as AssassinTrait
    trait.activeStage=Math.min(...trait.stages.keys())
    trait.applyModifier(u)
    const multiplier=trait.stages.get(trait.activeStage)!.executeDamageMultiplier
    if(wounded)t.maxHealth=t.health*10
    const hits=vi.spyOn(t,"takeDamage")
    charge()
    const before=t.health
    frame(rites.hidden)
    expect(t.health).toBeGreaterThan(0)
    expect(hits.mock.calls[0][5]).toBe(u.abilityName)
    const dagger=hits.mock.results[0].value
    const bonus=wounded ? dagger*multiplier : 0
    expect(hits.mock.calls.filter(c=>c[5]===trait.name)).toHaveLength(wounded?1:0)
    if(wounded)expect(hits.mock.calls[1]).toEqual([bonus,u,"true",false,false,trait.name])
    expect(before-t.health).toBeCloseTo(dagger+bonus)
})
it("Holy heals once, Assassin boosts crit, Smite reacts to the dagger",()=>{
    const {u,t,scene,addPlayer,frame,charge}=setup()
    const ally=addPlayer(new Lalatina(scene,"pal"),100,180)
    ally.manaLocked=true
    ally.health/=2
    const heal=vi.spyOn(ally,"heal")
    const base=u.critChance
    for (const key of ["Holy","Assassin"]) {
        const trait=TraitsRegistry.create(key)
        expect(trait.comp).toContain(u.name)
        trait.activeStage=Math.min(...trait.stages.keys())
        trait.activeComp=new Set(trait.comp)
        trait.applyModifier(u)
    }
    expect(TraitsRegistry.create("Sniper").comp).not.toContain(u.name)
    expect(u.critChance).toBeGreaterThan(base)
    new SmiteAura(ally).applyModifier(u)
    u.critChance=100
    const hits=vi.spyOn(t,"takeDamage")
    charge()
    expect(heal).toHaveBeenCalledTimes(1)
    frame(rites.hidden)
    expect(hits.mock.calls.filter(c=>c[5]===u.abilityName && c[3])).toHaveLength(1)
    expect(hits.mock.calls.filter(c=>c[5]==="Smite Aura")).toHaveLength(1)
})
