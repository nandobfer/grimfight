import { expect, it, vi } from "vitest"
import { createRequire } from "node:module"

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

import { createCombatArena } from "../support/combatArena"
import { Game } from "../../src/game/scenes/Game"
import { Zombie } from "../../src/game/creature/monsters/Zombie"
import { ArmoredSkeleton } from "../../src/game/creature/monsters/ArmoredSkeleton"
import { SkeletonArcher } from "../../src/game/creature/monsters/SkeletonArcher"
import { ParticleBurstPool } from "../../src/game/fx/ParticleBurstPool"
import { createBurstEmitter } from "../../src/game/fx/Blood"
import { GRAPHICS_PROFILES } from "../../src/game/systems/Graphics/GraphicsQuality"

function loadEmitter() {
    vi.stubGlobal("importScripts", () => {})
    try {
        return createRequire(import.meta.url)(
            "phaser/src/gameobjects/particles/ParticleEmitter",
        ) as typeof Phaser.GameObjects.Particles.ParticleEmitter
    } finally {
        vi.unstubAllGlobals()
    }
}
const Emitter = loadEmitter()

function arena() {
    const { scene, addPlayer, addEnemy } = createCombatArena()
    const attacker = addPlayer(new Zombie(scene))
    const marks: Phaser.GameObjects.Image[] = []
    scene.onHitFx = Game.prototype.onHitFx
    Object.assign(scene, {
        perRoundFx: { add: (mark: Phaser.GameObjects.Image) => marks.push(mark) },
    })
    const emitters: Phaser.GameObjects.Particles.ParticleEmitter[] = []
    const numbers: (Phaser.GameObjects.Sprite & { layers: Phaser.GameObjects.Text[] })[] = []
    // Only the display factories and texture lookup are headless; Phaser selects and fires each particle.
    Object.assign(scene.add, {
        particles(x: number, y: number, key: string, config: Phaser.Types.GameObjects.Particles.ParticleEmitterConfig) {
            const atlas = scene.textures.get(key)
            const texture = {
                key,
                get: (name?: string) => {
                    if (name && !atlas.has(name)) throw Error(`Missing ${key} frame ${name}`)
                    return { name, texture }
                },
            }
            const sys = { game: { renderer: null }, textures: { get: () => texture }, queueDepthSort() {} }
            const emitter = new Emitter({ sys, anims: scene.anims } as unknown as Phaser.Scene, x, y, key, config)
            emitters.push(emitter)
            return emitter
        },
        text: () =>
            Object.assign(new Phaser.GameObjects.Sprite(scene, 0, 0, ""), {
                text: "",
                setShadow() {
                    return this
                },
                setBlendMode() {
                    return this
                },
                setText(value: string) {
                    this.text = value
                    return this
                },
            }),
        container(x: number, y: number, layers: Phaser.GameObjects.Text[]) {
            const entry = Object.assign(new Phaser.GameObjects.Sprite(scene, x, y, ""), { layers })
            numbers.push(entry)
            return entry
        },
    })
    const pool = new ParticleBurstPool(
        (style, max) => createBurstEmitter(scene, style, 0, 0, max),
        () => GRAPHICS_PROFILES.normal,
    )
    scene.particleBursts = pool
    const burst = vi.spyOn(pool, "burst")
    return { scene, attacker, addEnemy, marks, burst, emitters, numbers }
}

const victims = [Zombie, ArmoredSkeleton, SkeletonArcher].map((Unit) => ({ name: Unit.name, Unit }))
it.each(victims)("shows the hit and damage on the active $name", ({ Unit }) => {
    const { scene, attacker, addEnemy, emitters, numbers } = arena()
    const victim = addEnemy(new Unit(scene), 115, 201)
    victim.armor = 0
    const key = Unit === Zombie ? "fx-blood-drop" : "fx-bone-shard"
    const frames = scene.textures.get(key).customData.animations.play
    const live = () => {
        const particles: Phaser.GameObjects.Particles.Particle[] = []
        for (const emitter of emitters) emitter.forEachAlive((p) => particles.push(p), emitter)
        return particles
    }
    expect(scene.state).toBe("fighting")
    for (const damage of [11, 17]) {
        const previous = new Set(live())
        const count = numbers.length
        const health = victim.health
        victim.takeDamage(damage, attacker, "normal")
        expect(victim.health).toBe(health - damage)
        expect(numbers).toHaveLength(count + 1)
        const entry = numbers[count]
        expect(entry).toMatchObject({ visible: true, alpha: 1, x: victim.x, y: victim.y - 18 })
        expect(entry.layers).toHaveLength(2)
        for (const layer of entry.layers) {
            expect(layer).toMatchObject({ visible: true, alpha: 1, text: String(damage) })
            expect(layer.scale).toBeGreaterThan(0)
        }
        const added = live().filter((p) => !previous.has(p))
        expect(added.length).toBeGreaterThan(0)
        for (const p of added) {
            expect(p.emitter.visible).toBe(true)
            expect(p.alpha * p.emitter.alpha).toBeGreaterThan(0)
            expect(p.scaleX * p.scaleY).toBeGreaterThan(0)
            expect(p.texture.key).toBe(key)
            expect(frames).toContain(p.frame.name)
            expect(p.worldPosition).toMatchObject({ x: victim.x, y: victim.y })
        }
    }
})

it.each(victims)("dispatches by victim and keeps deaths independent of hit feedback: $name", ({ Unit }) => {
    const { scene, attacker, addEnemy, marks, burst } = arena()
    const victim = addEnemy(new Unit(scene), 0, 0)
    addEnemy(new Zombie(scene), 50, 50)
    victim.armor = 0
    victim.shield = 15
    const health = victim.health
    for (const crit of [true, false]) victim.takeDamage(10, attacker, "normal", crit)
    expect(victim.health).toBe(health - 5)
    expect(burst).toHaveBeenCalledTimes(2)
    expect(burst).toHaveBeenCalledWith(Unit === Zombie ? "blood" : "bone", 0, 0, expect.any(Number))
    victim.takeDamage(victim.health + 1, attacker, "true")
    expect(burst).toHaveBeenCalledTimes(2)
    expect(marks).toHaveLength(Unit === Zombie ? 1 : 0)
    if (Unit === Zombie)
        expect(marks[0]).toMatchObject({
            x: 0,
            y: 10,
            depth: victim.depth - 1,
            state: scene.floor,
        })
    marks.forEach((mark) => mark.destroy())
    expect(victim.active).toBe(false)
})

it("keeps silent damage, blocked blows and absent victims silent", () => {
    const { scene, attacker, addEnemy, burst } = arena()
    const victim = addEnemy(new Zombie(scene))
    victim.armor = 100
    victim.takeDamage(5, attacker, "normal")
    for (const type of ["true", "dark", "heal", "block"] as const) scene.onHitFx(type, 0, 0, victim)
    scene.onHitFx("normal", 0, 0)
    expect(burst).not.toHaveBeenCalled()
})
