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
import { Skeleton } from "../../src/game/creature/monsters/Skeleton"
import { DarkCleave } from "../../src/game/objects/Projectile/DarkCleave"
import { createCombatArena } from "../support/combatArena"
import { EventBus } from "../../src/game/tools/EventBus"
import { EdnoSpectralShield } from "../../src/game/fx/EdnoSpectralShield"

it("regenerates to full before each independent launch, consuming mana before the sweep", () => {
    const arena = createCombatArena()
    const { scene } = arena
    const a = arena.addPlayer(new Clover(scene, "a"), 100, 100)
    const victim = arena.addEnemy(new Skeleton(scene), 110, 100)
    victim.maxHealth = victim.health = 5000
    a.target = victim
    const shots: DarkCleave[] = [],
        numbers: { front: { text: string } }[] = []
    Object.assign(scene, { walls: { getChildren: () => [] }, projectiles: { add: (p: DarkCleave) => shots.push(p) } })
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
            const entry = new Phaser.GameObjects.Sprite(scene, 0, 0, "") as Phaser.GameObjects.Sprite & (typeof numbers)[number]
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
            const hp = victim.health
            const remaining = ((a.maxMana - a.mana) * 1000) / a.manaPerSecond
            a.regenMana(remaining - 1)
            a.regenMana(0)
            expect(shots).toHaveLength(i)
            a.regenMana(2)
            expect(mana.slice(i * 2)).toEqual([a.maxMana, 0])
            expect(shots).toHaveLength(i + 1)
            expect(hit).toHaveBeenCalledTimes(i + 1)
            expect(hp - victim.health).toBeGreaterThan(0)
            expect(numbers[i].front.text).toBe(String(Math.round(hp - victim.health)))
            a.emit("animationstop")
            expect(shots[i].active).toBe(true)
            expect(shots[i].visible).toBe(true)
            expect(arena.overlaps.every((o) => o.destroyed)).toBe(true)
        }
        expect(new Set(shots).size).toBe(2)
        expect(new Set(numbers).size).toBe(2)
    } finally {
        EventBus.emit("gamestate", "idle")
    }
    expect(shots.every((p) => !p.active)).toBe(true)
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
