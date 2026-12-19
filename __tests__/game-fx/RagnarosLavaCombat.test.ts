import { expect, it, vi, afterEach } from "vitest"
const runtime = await vi.hoisted(async () => {
    const { createPhaserRuntimeStub } = await import("../support/phaserRuntimeStub")
    const stub = createPhaserRuntimeStub()
    Object.assign(globalThis, { Phaser: stub })
    return stub
})
vi.mock(
    "phaser",
    () =>
        new Proxy(
            { __esModule: true },
            { get: (obj, key) => (key === "default" ? runtime : key in obj ? Reflect.get(obj, key) : runtime[key]), has: () => true },
        ),
)
import "../../src/game/scenes/Game"
import { createCombatArena } from "../support/combatArena"
import { Ragnaros } from "../../src/game/creature/classes/Ragnaros"
import { Skeleton } from "../../src/game/creature/monsters/Skeleton"
import { CombatClock } from "../../src/game/systems/CombatClock"
import { EventBus } from "../../src/game/tools/EventBus"
import { fxTextures } from "../support/fxTextures"
import { ragnarosVisuals } from "../../src/game/fx/visual/EffectVisualRegistry"
import { calculateRagnarosLavaRetaliationDamage } from "../../src/game/creature/classes/RagnarosLavaRetaliation"
import {
    RAGNAROS_LAVA_RETALIATION_COOLDOWN_MS as cooldown,
    RAGNAROS_LAVA_RETALIATION_RANGE as range,
    RAGNAROS_LAVA_RETALIATION_HALF_ANGLE as half,
} from "../../src/game/creature/classes/RagnarosLavaRetaliation"

afterEach(() => {
    EventBus.emit("gamestate", "idle")
    vi.restoreAllMocks()
})
function setup() {
    const arena = createCombatArena()
    const { scene } = arena
    const clock = new CombatClock()
    Object.assign(scene, { combatClock: clock })
    const rag = arena.addPlayer(new Ragnaros(scene, "rag"), 0, 14)
    const enemy = (x: number, y = 0) => arena.addEnemy(new Skeleton(scene), x, y)
    const casts = vi.fn(() => rag.target)
    rag.on("cast", casts)
    return { ...arena, clock, rag, enemy, casts }
}

it("resolves a distant attacker, both sides, arc and minions once before the animation advances", () => {
    const { rag, enemy, casts, scene, enemyTeam } = setup()
    const attacker = enemy(range * 2)
    const edge = (range / 2) * Math.tan(half)
    const inside = [enemy(range), enemy(range / 2, edge), enemy(range / 2, -edge)]
    const minion = new Skeleton(scene)
    enemyTeam.minions.add(minion)
    minion.refreshStats()
    minion.teleportTo(range / 3, 0)
    inside.push(minion)
    const hidden = enemy(range / 4)
    hidden.canBeTargeted = false
    const outside = [attacker, hidden, enemy(-1), enemy(range + 0.01), enemy(range / 2, edge + 0.01), enemy(range / 2, -edge - 0.01)]
    rag.target = inside[0]
    const hits = [...inside, ...outside].map((u) => vi.spyOn(u, "takeDamage"))
    rag.takeDamage(1, attacker, "true")
    expect(casts.mock.results[0].value).toBe(attacker)
    expect(rag.target).toBe(inside[0])
    hits.forEach((hit, i) => {
        expect(hit).toHaveBeenCalledTimes(i < inside.length ? 1 : 0)
        if (i < inside.length) expect(hit).toHaveBeenCalledWith(expect.any(Number), rag, "fire", expect.any(Boolean), true, rag.abilityName)
    })
})

it.each([0.5, 1, 2, 4])("gates positive damage and respects cooldown at %sx", (speed) => {
    const { rag, enemy, casts, scene, clock } = setup()
    const attacker = enemy(range / 2)
    const hit = () => rag.takeDamage(1, attacker, "true")
    scene.state = "idle"
    hit()
    scene.state = "fighting"
    attacker.canBeTargeted = false
    hit()
    attacker.canBeTargeted = true
    attacker.active = false
    hit()
    attacker.active = true
    rag.takeDamage(0, attacker, "physical")
    expect(casts).not.toHaveBeenCalled()
    clock.setSpeed(speed)
    hit()
    hit()
    clock.advance((cooldown - 1) / speed)
    hit()
    expect(casts).toHaveBeenCalledTimes(1)
    clock.advance(1 / speed)
    hit()
    expect(casts).toHaveBeenCalledTimes(2)
})

it.each([0.25, 4])("resolves the same damage despite a different crop and %sx clip rate", (factor) => {
    const { rag, enemy, scene, casts } = setup()
    const attacker = enemy(range / 2)
    const { textureKey } = ragnarosVisuals.cone
    const texture = fxTextures.get(textureKey)!
    const { clips, frames } = texture.customData
    clips.play.fps *= factor
    clips.play.duration /= factor
    for (const frame of Object.values(frames) as { spriteSourceSize: { x: number } }[]) frame.spriteSourceSize.x += 1
    Object.assign(scene, { textures: { get: (key: string) => key === textureKey ? texture : fxTextures.get(key) } })
    const sprites = vi.spyOn(scene.add, "sprite")
    const hits = vi.spyOn(attacker, "takeDamage")
    const value = calculateRagnarosLavaRetaliationDamage(rag.abilityPower)
    vi.spyOn(rag, "calculateDamage").mockImplementation(amount => ({ value: amount, crit: false }))
    rag.takeDamage(1, attacker, "true")
    expect(hits).toHaveBeenCalledWith(value, rag, "fire", false, true, rag.abilityName)
    const cone = sprites.mock.results[sprites.mock.calls.findIndex(args => args[2] === textureKey)].value
    rag.setPosition(range, range)
    attacker.setPosition(-range, 0)
    scene.events.emit("postupdate")
    expect([cone.x, cone.y, cone.rotation]).toEqual([0, 0, 0])
    cone.emit("animationupdate")
    cone.emit("animationcomplete")
    expect(hits).toHaveBeenCalledTimes(1)
    expect(casts).toHaveBeenCalledTimes(1)
})
