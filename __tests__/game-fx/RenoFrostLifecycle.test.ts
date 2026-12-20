import "../support/skeletonRuntime"
import { EventEmitter } from "node:events"
import { afterEach, expect, it } from "vitest"
import "../../src/game/scenes/Game"
import { CharacterRegistry } from "../../src/game/creature/CharacterRegistry"
import type { Reno } from "../../src/game/creature/classes/Reno"
import { MonsterRegistry } from "../../src/game/creature/monsters/MonsterRegistry"
import { RenoFrostChargeFx } from "../../src/game/fx/RenoFrostChargeFx"
import { RenoFrostReleaseFx } from "../../src/game/fx/RenoFrostReleaseFx"
import { RenoFrostImpactFx } from "../../src/game/fx/RenoFrostImpactFx"
import { Freeze } from "../../src/game/objects/StatusEffect/Freeze"
import { EventBus } from "../../src/game/tools/EventBus"
import { createCombatArena } from "../support/combatArena"

afterEach(() => {
    EventBus.emit("gamestate", "idle")
})

function arena() {
    const { scene, addPlayer, addEnemy, overlaps, playAnimation } = createCombatArena()
    const events = new EventEmitter()
    const sprites: Phaser.GameObjects.Sprite[] = []
    Object.assign(scene, { events, perRoundFx: { add: (s: Phaser.GameObjects.Sprite) => sprites.push(s) } })
    const enemy = addEnemy(MonsterRegistry.create("skeleton", scene), 200, 90)
    const archer = (id: string) => {
        const r = addPlayer(CharacterRegistry.create("reno", scene, id) as Reno)
        r.target = enemy
        return r
    }
    const reno = archer("one")
    const charges = () => sprites.filter((s) => s.active && s instanceof RenoFrostChargeFx)
    for (let i = 0; i < 3; i++) reno.landAttack()
    expect(charges()).toHaveLength(0)
    reno.landAttack()
    expect(charges()).toHaveLength(1)
    return { scene, events, sprites, charges, archer, reno, enemy, overlaps, playAnimation, addEnemy }
}

it("flashes only once, at the fifth shot's bow origin and angle", () => {
    const { reno, enemy, sprites, events } = arena()
    const releases = () => sprites.filter((s) => s instanceof RenoFrostReleaseFx)
    expect(releases()).toHaveLength(0)
    reno.getAttackingAnimation()
    const { x, y } = reno.shotOrigin()
    reno.landAttack()
    expect(releases()).toHaveLength(1)
    expect(releases()[0]).toMatchObject({ x, y, rotation: Math.atan2(enemy.y - y, enemy.x - x) })
    reno.landAttack()
    expect(releases()).toHaveLength(1)
    events.emit("gamestate", "idle")
})

it("pierces a splitting Slime without a false rupture and still hits the next enemy", () => {
    const { scene, reno, enemy, overlaps, sprites, addEnemy, events } = arena()
    const slime = addEnemy(MonsterRegistry.create("slime", scene), 100, 45)
    reno.landAttack()
    const shot = overlaps.at(-1)!.projectile
    const hit = overlaps.find((o) => o.projectile === shot && o.group?.contains(slime))!
    slime.castAbility()
    expect(slime).toMatchObject({ active: true, isInvulnerable: true })
    const hp = slime.health
    hit.callback(shot, slime)
    expect(slime.health).toBe(hp)
    expect(shot.active).toBe(true)
    const impacts = () => sprites.filter((s) => s instanceof RenoFrostImpactFx)
    expect(impacts()).toHaveLength(0)
    const before = enemy.health
    hit.callback(shot, enemy)
    expect(enemy.health).toBeLessThan(before)
    expect(impacts()).toHaveLength(1)
    events.emit("gamestate", "idle")
})

it("cancels a frozen windup without spending the charge or replaying the shot", () => {
    const { reno, enemy, playAnimation, overlaps, charges, events } = arena()
    const before = overlaps.length
    reno.startAttack()
    const freeze = new Freeze(reno, enemy, 100)
    freeze.start()
    playAnimation(reno)
    freeze.expire()
    playAnimation(reno)
    expect(overlaps.length).toBe(before)
    expect(charges()).toHaveLength(1)
    reno.startAttack()
    playAnimation(reno)
    expect(overlaps.at(-1)?.projectile).toMatchObject({ sprite: "fx-reno-frost-lance" })
    events.emit("gamestate", "idle")
})

it.each(["frozen", "died"])("retains flight and exactly one rupture after owner %s", (end) => {
    const { reno, enemy, overlaps, sprites, events } = arena()
    reno.landAttack()
    const shot = overlaps.at(-1)!.projectile
    const hit = overlaps.find((o) => o.projectile === shot && o.group?.contains(enemy))!
    if (end === "frozen") new Freeze(reno, enemy, 100).start()
    else {
        reno.active = false
        reno.emit("died")
    }
    const hp = enemy.health
    hit.callback(shot, enemy)
    hit.callback(shot, enemy)
    expect(enemy.health).toBeLessThan(hp)
    expect(sprites.filter((s) => s instanceof RenoFrostImpactFx)).toHaveLength(1)
    events.emit("gamestate", "idle")
    expect(sprites.filter((s) => s instanceof RenoFrostImpactFx && s.active)).toHaveLength(0)
})

it("follows each archer after physics and resumes only after the last freeze", () => {
    const { events, charges, archer, reno, enemy, sprites } = arena()
    const other = archer("two")
    for (let i = 0; i < 4; i++) other.landAttack()
    const [first, second] = charges()
    const density = first.scaleX / reno.scaleX
    reno.setPosition(80, 100).setScale(2).setDepth(8)
    events.emit("postupdate")
    expect(first).toMatchObject({ x: 80, y: 68, scaleX: 2 * density, depth: 9 })
    const freeze = new Freeze(reno, enemy, 800),
        next = new Freeze(reno, enemy, 900)
    freeze.start()
    next.start()
    expect(first.active).toBe(false)
    freeze.expire()
    expect(charges()).toEqual([second])
    next.expire()
    expect(charges()).toHaveLength(2)
    reno.landAttack()
    expect(charges()).toEqual([second])
    expect(sprites.at(-1)).toBeInstanceOf(RenoFrostReleaseFx)
    events.emit("gamestate", "idle")
    expect(events.listenerCount("postupdate")).toBe(0)
    expect(sprites.some((s) => s.active)).toBe(false)
})

it.each(["died", "destroy", "shutdown", "idle", "refresh", "reset"])("drops pending charge on %s", (end) => {
    const { events, reno, charges } = arena()
    if (end === "refresh") reno.refreshStats()
    else if (end === "reset") reno.reset()
    else if (end === "idle") events.emit("gamestate", "idle")
    else if (end === "shutdown") events.emit(end)
    else reno.emit(end)
    expect(charges()).toHaveLength(0)
    expect(events.listenerCount("postupdate")).toBe(0)
})

it("keeps the confirmed lethal impact for one render and releases the flight", () => {
    const { scene, events, reno, enemy, overlaps, sprites } = arena()
    reno.landAttack()
    const shot = overlaps.at(-1)!.projectile
    const hit = overlaps.find((o) => o.projectile === shot && o.group?.contains(enemy))!
    enemy.health = 1
    hit.callback(shot, enemy)
    expect(enemy.health).toBeLessThanOrEqual(0)
    expect(enemy.active).toBe(false)
    expect(scene.state).toBe("idle")
    expect(scene.roundFlow.isEnding).toBe(true)
    const impact = sprites.at(-1)!
    expect(impact).toBeInstanceOf(RenoFrostImpactFx)
    expect(impact).toMatchObject({ active: true, visible: true, x: enemy.x, y: enemy.y })
    expect(impact.alpha * impact.scaleX * impact.scaleY).toBeGreaterThan(0)
    expect(shot.active).toBe(false)
    events.emit("render")
    expect(impact.active).toBe(false)
    expect(events.listenerCount("render")).toBe(0)
})
