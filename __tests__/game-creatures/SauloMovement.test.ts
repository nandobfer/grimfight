import { afterAll, describe, expect, it, vi } from "vitest"
import { EventEmitter } from "node:events"
import { readFileSync } from "node:fs"
import type { Game } from "../../src/game/scenes/Game"
import type { Creature } from "../../src/game/creature/Creature"
import { SAULO_GAS_CLOUD_DURATION_MS, SAULO_GAS_EMIT_INTERVAL_MS, SAULO_GAS_EMIT_DISTANCE } from "../../src/game/creature/classes/SauloPoisonGas"
import { FakeAnimationManager } from "../support/fakeAnimationManager"

vi.mock("../../src/game/creature/character/Character", async () => {
    const { EventEmitter } = await import("node:events")
    return { Character: class extends EventEmitter {
        x = 100
        y = 75
        scaleX = 1
        scaleY = 1
        displayOriginX = 10
        displayOriginY = 20
        speed = 110
        active = true
        health = 100
        moveLocked = false
        frozen = false
        facing = "right"
        depth = 1
        target?: Creature
        body = { offset: { x: 0, y: 0 }, width: 20, height: 20, velocity: { x: 0, y: 0 },
            reset: (x: number, y: number) => { this.x = x; this.y = y; this.body.velocity = { x: 0, y: 0 } } }
        constructor(public scene: Game) { super() }
        getEnemyTeam() { return this.scene.enemyTeam }
        getFartestEnemy() { return this.scene.enemyTeam.getChildren()[0] }
        getAnimationTextureName() { return "saulo" }
        play() { return this }
        stopMoving() { this.body.velocity = { x: 0, y: 0 } }
        idle() {}
        updateFacingDirection() {}
        update() { this.withTargetUpdate() }
        withTargetUpdate() {}
        destroy() { this.active = false; this.removeAllListeners() }
    } }
})
vi.mock("../../src/game/objects/StatusEffect/Dot", () => ({ Dot: class { start() {} } }))
vi.mock("../../src/game/objects/StatusEffect/Hot", () => ({ Hot: class {} }))

import { Saulo } from "../../src/game/creature/classes/Saulo"

vi.stubGlobal("Phaser", {
    Math: {
        FloatBetween: () => 0,
        Clamp: (value: number, min: number, max: number) => Math.max(min, Math.min(max, value)),
        RadToDeg: (value: number) => value * 180 / Math.PI,
        Angle: { Between: (x: number, y: number, tx: number, ty: number) => Math.atan2(ty - y, tx - x) },
        Distance: { Between: (x: number, y: number, tx: number, ty: number) => Math.hypot(tx - x, ty - y) },
    },
    Physics: { Arcade: { StaticBody: class {} } },
    BlendModes: { ADD: 1 },
})
afterAll(() => vi.unstubAllGlobals())

const gasAtlas = JSON.parse(readFileSync("public/assets/particles/rig/saulo-poison-gas.json", "utf8"))

class FakeGasSprite {
    x: number
    y: number
    depth = 0
    rotation = 0
    scale = 1
    originX = 0.5
    originY = 0.5
    active = true
    destroyed = false
    scene: unknown
    frames: string[] = []
    destroy = vi.fn(() => {
        this.active = false
        this.destroyed = true
    })
    constructor(scene: unknown, x: number, y: number) {
        this.scene = scene
        this.x = x
        this.y = y
    }
    setOrigin(x: number, y = x) { this.originX = x; this.originY = y; return this }
    setScale(value: number) { this.scale = value; return this }
    setDepth(value: number) { this.depth = value; return this }
    setPosition(x: number, y: number) { this.x = x; this.y = y; return this }
    setRotation(value: number) { this.rotation = value; return this }
    setFrame(value: string) { this.frames.push(value); return this }
}

function setup() {
    const enemy = { active: true, canBeTargeted: true, x: 60, y: 75, target: undefined as unknown }
    const sprites: FakeGasSprite[] = []
    const graphic = { active: true, depth: 0, scene: {}, setDepth: vi.fn().mockReturnThis(),
        clear: vi.fn(), lineStyle: vi.fn(), beginPath: vi.fn(), moveTo: vi.fn(), lineTo: vi.fn(), strokePath: vi.fn(), destroy: vi.fn() }
    const added: unknown[] = [], removed: unknown[] = []
    const scene = {
        events: new EventEmitter(),
        state: "fighting", enemyTeam: { getChildren: () => [enemy] }, arenaBounds:{left:0,top:0,right:200,bottom:150},
        grid: { cellW: 50, cellH: 50, cols: 4, rows: 3, cellToCenter: () => ({ x: 25, y: 25 }) },
        physics: { velocityFromAngle: (degrees: number, speed: number, velocity: { x: number; y: number }) => {
            velocity.x = Math.cos(degrees * Math.PI / 180) * speed
            velocity.y = Math.sin(degrees * Math.PI / 180) * speed
        } },
        textures: { get: () => ({ customData: gasAtlas, has: (name: string) => name in gasAtlas.frames }) },
        anims: new FakeAnimationManager(),
        add: {
            graphics: () => graphic,
            sprite: (x: number, y: number) => {
                const sprite = new FakeGasSprite(scene, x, y)
                sprites.push(sprite)
                return sprite
            },
        },
        perRoundFx: {
            add: (object: unknown) => added.push(object),
            remove: (object: unknown) => removed.push(object),
        },
    }
    const saulo = new Saulo(scene as unknown as Game, "test")
    saulo.target = enemy as unknown as Creature
    enemy.target = saulo
    return { saulo, scene, graphic, sprites, added, removed }
}

describe("Saulo runaway movement", () => {
    it("retains emission remainder, respects minimum spacing and replaces expired gas when stationary", () => {
        const { saulo, scene, sprites } = setup()
        const interval = SAULO_GAS_EMIT_INTERVAL_MS
        saulo.update(0, interval - 1)
        expect(sprites).toHaveLength(0)
        saulo.update(0, 2)
        saulo.x += SAULO_GAS_EMIT_DISTANCE - 1
        saulo.update(0, interval - 1)
        expect(sprites).toHaveLength(1)
        saulo.x++
        saulo.update(0, 0)
        expect(sprites).toHaveLength(2)
        saulo.x += SAULO_GAS_EMIT_DISTANCE + 1
        saulo.update(0, interval)
        expect(sprites).toHaveLength(3)
        scene.events.emit("update", 0, SAULO_GAS_CLOUD_DURATION_MS)
        saulo.update(0, interval)
        expect(sprites).toHaveLength(4)
    })
    it("turns immediately at a wall with a pursuer behind him and runs across the arena again", () => {
        const { saulo } = setup()
        saulo.withTargetUpdate()
        expect(saulo.body.velocity.x).toBeGreaterThan(0)
        saulo.body.reset(190, 75)
        saulo.withTargetUpdate()
        expect(saulo.body.velocity.x).toBeLessThan(0)
        expect(saulo.x + saulo.body.width / 2).toBe(200)
        saulo.body.reset(10, 75)
        saulo.withTargetUpdate()
        expect(saulo.body.velocity.x).toBeGreaterThan(0)
    })

    it("escapes an existing corner even if the random direction points outward", () => {
        const { saulo } = setup()
        saulo.body.reset(190, 20)
        saulo.withTargetUpdate()
        expect(saulo.body.velocity.x).toBeLessThan(0)
    })

    it("clamps an overshot frame at the physical wall and reverses boosted movement", () => {
        const { saulo } = setup()
        saulo.speed *= 3
        saulo.update(0, 0)
        saulo.body.reset(240, 75)
        saulo.update(16, 16)
        expect(saulo.x).toBe(190)
        expect(saulo.body.velocity.x).toBeLessThan(0)
    })

    it("keeps freeze and movement locks effective while on a wall", () => {
        const { saulo } = setup()
        saulo.body.reset(190, 75)
        saulo.frozen = true
        saulo.withTargetUpdate()
        expect(saulo.body.velocity.x).toBe(0)
        saulo.frozen = false
        saulo.moveLocked = true
        saulo.withTargetUpdate()
        expect(saulo.body.velocity.x).toBe(0)
        saulo.moveLocked = false
        saulo.withTargetUpdate()
        expect(saulo.body.velocity.x).toBeLessThan(0)
    })

    it("keeps a cloud alive until its configured lifetime and cleans it when expired", () => {
        const { saulo, graphic, scene, sprites, added, removed } = setup()
        saulo.update(0, SAULO_GAS_EMIT_INTERVAL_MS)
        expect(sprites).toHaveLength(1)
        expect(added).toContain(sprites[0])
        expect(added).toContain(graphic)
        // A nuvem nasce com idade zero; seu ciclo segue o update da cena,
        // independentemente do update ou do estado de vida do personagem.
        const clearCalls = graphic.clear.mock.calls.length
        scene.events.emit("update", 1, SAULO_GAS_CLOUD_DURATION_MS - 1)
        expect(sprites[0].destroy).not.toHaveBeenCalled()
        expect(graphic.clear).toHaveBeenCalledTimes(clearCalls)
        expect(sprites[0].frames.at(-1)).toBe(gasAtlas.animations.play.at(-1))
        scene.events.emit("update", 2, 1)
        expect(sprites[0].destroy).toHaveBeenCalledOnce()
        expect(graphic.destroy).toHaveBeenCalledOnce()
        expect(removed).toContain(sprites[0])
    })

    it("keeps existing clouds aging after Saulo dies without emitting new ones", () => {
        const { saulo, graphic, scene, sprites, added } = setup()
        saulo.update(0, SAULO_GAS_EMIT_INTERVAL_MS)
        saulo.health = 0
        saulo.update(1, SAULO_GAS_EMIT_INTERVAL_MS)
        expect(added.filter((object) => object !== graphic)).toHaveLength(1)
        scene.events.emit("update", 2, SAULO_GAS_CLOUD_DURATION_MS - 1)
        expect(sprites[0].destroy).not.toHaveBeenCalled()
        scene.events.emit("update", 3, 1)
        expect(sprites[0].destroy).toHaveBeenCalledOnce()
        expect(graphic.destroy).toHaveBeenCalledOnce()
    })

    it("cleans existing clouds when the round stops fighting", () => {
        const { saulo, graphic, scene, sprites } = setup()
        saulo.update(0, SAULO_GAS_EMIT_INTERVAL_MS)
        scene.state = "idle"
        scene.events.emit("update", 1, 0)
        expect(sprites[0].destroy).toHaveBeenCalledOnce()
        expect(graphic.destroy).toHaveBeenCalledOnce()
        scene.events.emit("update", 2, SAULO_GAS_CLOUD_DURATION_MS)
        expect(sprites[0].destroy).toHaveBeenCalledOnce()
        expect(graphic.destroy).toHaveBeenCalledOnce()
    })

    it("removes the scene lifecycle listener and clouds when Saulo is destroyed", () => {
        const { saulo, graphic, scene, sprites } = setup()
        expect(scene.events.listenerCount("update")).toBe(1)
        saulo.update(0, SAULO_GAS_EMIT_INTERVAL_MS)
        saulo.destroy()
        expect(scene.events.listenerCount("update")).toBe(0)
        expect(sprites[0].destroy).toHaveBeenCalledOnce()
        expect(graphic.destroy).toHaveBeenCalledOnce()
        scene.events.emit("update", 1, SAULO_GAS_CLOUD_DURATION_MS)
        expect(sprites[0].destroy).toHaveBeenCalledOnce()
    })
})
