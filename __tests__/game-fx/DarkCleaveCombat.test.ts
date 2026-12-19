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
            {
                get: (target, key) => (key === "default" ? runtime : key in target ? Reflect.get(target, key) : runtime[key]),
                has: () => true,
            },
        ),
)

import "../../src/game/scenes/Game"
import { Clover } from "../../src/game/creature/classes/Clover"
import { CLOVER_DARK_CLEAVE_HIT_RADIUS } from "../../src/game/creature/classes/CloverDarkCleave"
import { Skeleton } from "../../src/game/creature/monsters/Skeleton"
import { DarkCleave } from "../../src/game/objects/Projectile/DarkCleave"
import { createCombatArena } from "../support/combatArena"
import { createRequire } from "node:module"
import { EventBus } from "../../src/game/tools/EventBus"
import { EdnoSpectralShield } from "../../src/game/fx/EdnoSpectralShield"

it("regenerates for two launches and shows each damage number over the enemy reached in flight", () => {
    const arena = createCombatArena()
    const { scene } = arena
    const a = arena.addPlayer(new Clover(scene, "a"), 100, 100)
    const victims = [200, 300, 400].map((x) => arena.addEnemy(new Skeleton(scene), x, a.y))
    for (const victim of victims) victim.maxHealth = victim.health = 5000
    a.target = victims.at(-1)!
    const shots: DarkCleave[] = [],
        numbers: (Phaser.GameObjects.Sprite & { front: { text: string } })[] = []
    const Emitter = createRequire(import.meta.url)("phaser/src/events/EventEmitter.js") as typeof Phaser.Events.EventEmitter
    Object.assign(scene, {
        events: new Emitter(),
        walls: { getChildren: () => [] },
        projectiles: {
            add(shot: DarkCleave) {
                // The arena has no Arcade world. Record the actual launch velocity for each physics step.
                Object.assign(shot.body, { setVelocity: (x: number, y: number) => shot.setVelocity(x, y) })
                shots.push(shot)
            },
        },
    })
    Object.assign(scene.add, {
        text: () =>
            Object.assign(new Phaser.GameObjects.Sprite(scene, 0, 0, ""), {
                text: "",
                setShadow() {
                    return this
                },
                setText(text: string) {
                    this.text = text
                    return this
                },
            }),
        container: () => {
            const entry = new Phaser.GameObjects.Sprite(scene, 0, 0, "") as (typeof numbers)[number]
            numbers.push(entry)
            return entry
        },
    })
    const mana: number[] = []
    const begin = a.startCastingAbility.bind(a),
        cast = a.castAbility.bind(a)
    a.startCastingAbility = () => {
        mana.push(a.mana)
        begin()
    }
    a.castAbility = () => {
        mana.push(a.mana)
        return cast()
    }
    const hit = vi.spyOn(a, "onHit")
    try {
        for (let i = 0; i < 2; i++) {
            const hp = victims.map((victim) => victim.health)
            const remaining = ((a.maxMana - a.mana) * 1000) / a.manaPerSecond
            a.regenMana(remaining - 1)
            a.regenMana(0)
            expect(shots).toHaveLength(i)
            a.regenMana(2)
            expect(mana.slice(i * 2)).toEqual([a.maxMana, 0])
            expect(shots).toHaveLength(i + 1)
            const shot = shots[i]
            expect(victims[0].x - shot.x).toBeGreaterThan(CLOVER_DARK_CLEAVE_HIT_RADIUS)
            expect(victims.map((victim) => victim.health)).toEqual(hp)
            expect(numbers).toHaveLength(i * victims.length)
            a.emit("animationstop")
            expect(arena.overlaps.every((o) => o.destroyed)).toBe(true)
            for (const [index, victim] of victims.entries()) {
                const contact = i * victims.length + index
                expect(victim.health).toBe(hp[index])
                for (let frame = 0; frame < 60 && victim.health === hp[index]; frame++) {
                    const { x, y } = shot.body.velocity
                    shot.setPosition(shot.x + x / 60, shot.y + y / 60)
                    scene.events.emit(Phaser.Scenes.Events.POST_UPDATE)
                }
                const loss = hp[index] - victim.health
                expect(loss).toBeGreaterThan(0)
                expect(hit).toHaveBeenCalledTimes(contact + 1)
                expect(hit).toHaveBeenLastCalledWith(victim)
                expect(numbers).toHaveLength(contact + 1)
                const entry = numbers[contact]
                expect(entry.visible).toBe(true)
                expect(entry.alpha).toBe(1)
                expect(entry.front.text).toBe(String(Math.round(loss)))
                expect(Math.abs(entry.x - victim.x)).toBeLessThanOrEqual(2)
                expect(entry.y).toBe(victim.y - 18)
                expect(shot.active && shot.visible && shot.alpha > 0).toBe(true)
                expect(Math.hypot(shot.x - victim.x, shot.y - (victim.y - 14))).toBeLessThanOrEqual(CLOVER_DARK_CLEAVE_HIT_RADIUS)
            }
        }
        expect(new Set(shots).size).toBe(2)
        expect(new Set(numbers).size).toBe(2 * victims.length)
    } finally {
        EventBus.emit("gamestate", "idle")
    }
    expect(shots.every((p) => !p.active)).toBe(true)
})

it("still hits an enemy inside the launch radius immediately", () => {
    const { scene, addPlayer, addEnemy } = createCombatArena()
    const clover = addPlayer(new Clover(scene, "a"), 100, 100)
    const victim = addEnemy(new Skeleton(scene), 110, 100)
    clover.target = victim
    Object.assign(scene, { walls: { getChildren: () => [] } })
    const hp = victim.health
    try {
        clover.regenMana((clover.maxMana * 1000) / clover.manaPerSecond)
        expect(victim.health).toBeLessThan(hp)
    } finally {
        EventBus.emit("gamestate", "idle")
    }
})

it("intercepts one wave through Edno and clears the rest on floor teardown", () => {
    const { scene, addPlayer, addEnemy, overlaps } = createCombatArena()
    const clover = addPlayer(new Clover(scene, "a"), 100, 100)
    const target = addEnemy(new Skeleton(scene), 300, 100)
    clover.target = target
    const shots = new Set<DarkCleave>()
    Object.assign(scene, {
        walls: { getChildren: () => [] },
        projectiles: {
            add(p: DarkCleave) {
                shots.add(p)
                p.once("destroy", () => shots.delete(p))
            },
            clear(_remove: boolean, destroy: boolean) {
                if (destroy) for (const p of shots) p.destroy()
            },
        },
    })
    const timers = vi.spyOn(scene.time, "delayedCall")
    for (let i = 0; i < 3; i++) new DarkCleave(scene, clover, clover, 0, 1)
    const removals = timers.mock.results.map(({value}) => vi.spyOn(value, "remove"))
    const [p, q, r] = shots
    const shield = new EdnoSpectralShield(target, 1, () => {})
    const interception = overlaps.find((o) => o.group === scene.projectiles)!
    interception.callback(interception.projectile, p)
    shield.cleanup()
    expect(p.active).toBe(false)
    expect(q.active && r.active).toBe(true)
    scene.clearFloor()
    expect([q.active, r.active]).toEqual([false, false])
    expect(removals).toHaveLength(3)
    for (const remove of removals) expect(remove).toHaveBeenCalledOnce()
    expect(shots.size).toBe(0)
    expect(overlaps.every((o) => o.destroyed)).toBe(true)
})
