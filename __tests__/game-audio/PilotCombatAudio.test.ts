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
import { LAHERCE_VOLLEY_ARROWS } from "../../src/game/creature/classes/LaherceVolley"
import { EventBus } from "../../src/game/tools/EventBus"
import { Freeze } from "../../src/game/objects/StatusEffect/Freeze"
import { ChainLightning } from "../../src/game/systems/ChainLightning/ChainLightning"
import { AdventureCombatEvents } from "../../src/game/systems/Adventure/Multiplayer/AdventureCombatEvents"
import { collectedGold } from "../../src/game/systems/Adventure/Multiplayer/AdventureEconomyReplication"
import type { AdventureSession } from "../../src/game/systems/Adventure/Multiplayer/AdventureSession"
import { AdventureEconomy } from "../../src/game/systems/Adventure/Economy/AdventureEconomy"
import { AdventureLoot } from "../../src/game/systems/Adventure/Economy/AdventureLoot"
import { ItemRegistry } from "../../src/game/systems/Items/ItemRegistry"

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

it("Maximus manifesta e absorve; Megumin separa contato de fogo e explosão", () => {
    const { hero, cues, enemy, resolveProjectiles } = arena()
    const knight = hero("maximus")
    knight.castAbility()
    knight.takeDamage(1, enemy, "normal")
    expect(cues()).toEqual(["block", "block"])
    const mage = hero("megumin")
    mage.landAttack()
    resolveProjectiles()
    const before = enemy.health
    mage.castAbility()
    expect(enemy.health).toBeLessThan(before)
    expect(cues().slice(2)).toEqual(["fireball", "fireHit", "explosion"])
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
    expect(cues()).toContain("arrowHit")
    expect(EventBus.listenerCount("gamestate")).toBe(before)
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
    last.expire()
    addEnemy(MonsterRegistry.create("zombie", scene), 65, 20)
    ChainLightning.strike(hero("statikk"), enemy, { limit: 2, ratio: 0.5, source: "chain", damage: 1 })
    expect(cues()).toEqual(["freeze", "shatter", "lightning"])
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
        expect(sight).toHaveBeenCalledWith(enemy, event.point)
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
