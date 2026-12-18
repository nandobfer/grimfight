import "../support/skeletonRuntime"
import { afterEach, expect, it, vi } from "vitest"
import "../../src/game/scenes/Game"
import { CharacterRegistry } from "../../src/game/creature/CharacterRegistry"
import { MonsterRegistry } from "../../src/game/creature/monsters/MonsterRegistry"
import { IceShard } from "../../src/game/objects/Projectile/IceShard"
import { EventBus } from "../../src/game/tools/EventBus"
import { createCombatArena } from "../support/combatArena"

afterEach(() => {
    EventBus.emit("gamestate", "idle")
    vi.restoreAllMocks()
})

it("tracks the actual velocity through all octants", () => {
    const { scene, addPlayer } = createCombatArena()
    const mage = addPlayer(CharacterRegistry.create("jadis", scene, "a"))
    const shard = new IceShard(scene, 10, 20, mage)
    const rotation = vi.spyOn(shard, "setRotation")
    for (let i = 0; i < 8; i++) {
        const angle = (i * Math.PI) / 4
        Object.assign(shard.body!.velocity, { x: Math.cos(angle), y: Math.sin(angle) })
        shard.preUpdate(i, 16)
        expect(Math.cos(rotation.mock.calls.at(-1)![0]! - angle)).toBeCloseTo(1)
    }
    shard.destroy()
})

it("Reno fifth shot pierces two targets once each", () => {
    const { scene, addPlayer, addEnemy, overlaps } = createCombatArena()
    const reno = addPlayer(CharacterRegistry.create("reno", scene, "a"))
    const enemies = [60, 90].map((x) => addEnemy(MonsterRegistry.create("skeleton", scene), x, 0))
    reno.target = enemies[0]
    for (let i = 0; i < 5; i++) reno.landAttack()
    const shots = [...new Set(overlaps.map((o) => o.projectile).filter((o) => o instanceof IceShard))]
    expect(shots).toHaveLength(5)
    const big = shots[4]
    expect(big.speed).toBeGreaterThan(shots[0].speed)
    const hit = overlaps.find((o) => o.projectile === big && o.group?.contains(enemies[0]))!
    for (const unit of enemies) {
        const damage = vi.spyOn(unit, "takeDamage")
        hit.callback(big, unit)
        hit.callback(big, unit)
        expect(damage).toHaveBeenCalledOnce()
        expect(big.active).toBe(true)
    }
    shots.forEach((s) => s.destroy())
})
