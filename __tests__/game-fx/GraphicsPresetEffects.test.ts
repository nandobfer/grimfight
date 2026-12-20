import { describe, expect, it, vi } from "vitest"
import { FakeEmitter, FakeGroup, FakeScene } from "../support/fakePhaser"

vi.mock("phaser", async () => (await import("../support/fakePhaser")).fakePhaserModule)
vi.mock("../../src/game/objects/StatusEffect/Freeze", () => ({
    Freeze: class {
        start() {}
    },
}))
vi.mock("../../src/game/tools/Encounter", () => ({ generateEncounter: () => ({ monsters: [], isBoss: false }) }))

// The creature, item and monster registries import each other; load them in an order that resolves the cycles.
await import("../../src/game/creature/classes/Banguela")
await import("../../src/game/systems/Items/ItemRegistry")
await import("../../src/game/creature/monsters/MonsterRegistry")
const { EventBus } = await import("../../src/game/tools/EventBus")
const { Blizzard } = await import("../../src/game/fx/Blizzard")
const { Monster } = await import("../../src/game/creature/monsters/Monster")
const { GRAPHICS_PRESETS, GRAPHICS_PROFILES, GRAPHICS_PRESET_STORAGE_KEY } = await import("../../src/game/systems/Graphics/GraphicsQuality")
const { GraphicsQualityController } = await import("../../src/game/systems/Graphics/GraphicsQualityController")

type Preset = (typeof GRAPHICS_PRESETS)[number]

function attachController(scene: FakeScene, preset: Preset, webgl = true) {
    const store = new Map<string, string>([[GRAPHICS_PRESET_STORAGE_KEY, preset]])
    const controller = new GraphicsQualityController({
        capabilities: { webgl },
        bus: new FakeEmitter(),
        storage: { getItem: (key) => store.get(key) ?? null, setItem: (key, value) => void store.set(key, value), removeItem: () => undefined },
        lights: { add: () => scene.lights.addLight(), remove: (light) => scene.lights.removeLight(light as never) },
    })
    ;(scene as unknown as { graphicsQuality: unknown }).graphicsQuality = controller
    return controller
}

class FakeGlow {
    outerStrength = 0
    innerStrength = 0
    color = 0
    destroyed = false
    destroy() {
        this.destroyed = true
    }
}

class FakePostFx {
    readonly list: FakeGlow[] = []
    addGlow(color?: number) {
        const glow = new FakeGlow()
        glow.color = color ?? 0
        this.list.push(glow)
        return glow
    }
    remove(glow: FakeGlow) {
        const index = this.list.indexOf(glow)
        if (index >= 0) this.list.splice(index, 1)
    }
}

class FakeGraphics {
    x = 0
    y = 0
    depth = 0
    destroyed = false
    strokes: { width: number; color: number; alpha: number }[] = []
    private style = { width: 0, color: 0, alpha: 0 }
    setDepth(depth: number) {
        this.depth = depth
        return this
    }
    setPosition(x: number, y: number) {
        this.x = x
        this.y = y
        return this
    }
    clear() {
        this.strokes = []
        return this
    }
    lineStyle(width: number, color: number, alpha: number) {
        this.style = { width, color, alpha }
        return this
    }
    strokeCircle() {
        this.strokes.push({ ...this.style })
        return this
    }
    destroy() {
        this.destroyed = true
    }
}

function finishTweens(scene: FakeScene) {
    for (const tween of [...scene.tweens.active]) {
        scene.tweens.remove(tween)
        tween.config.onComplete?.()
    }
}

describe("FX lights follow the preset budget", () => {
    function castBlizzards(scene: FakeScene, count: number) {
        const enemies = new FakeGroup()
        enemies.minions = new FakeGroup()
        const target = Object.assign(new FakeEmitter(), { scene, x: 0, y: 0, active: true, team: enemies, statusEffects: new Set() })
        enemies.add(target)
        const caster = Object.assign(new FakeEmitter(), {
            scene,
            x: 0,
            y: 0,
            active: true,
            abilityName: "Blizzard",
            getEnemyTeam: () => enemies,
            stopChanneling: vi.fn(),
            calculateDamage: (value: number) => ({ value, crit: false }),
        })
        return Array.from({ length: count }, () => new Blizzard(caster as never, target as never, 1, 1, 1000, 100))
    }

    it.each(GRAPHICS_PRESETS)("%s: never more dynamic lights than the budget, and nothing left after the round", (preset) => {
        const scene = new FakeScene()
        const baseline = scene.snapshot()
        const controller = attachController(scene, preset)
        const gameStateListeners = EventBus.listenerCount("gamestate")

        castBlizzards(scene, 12)
        const cap = Math.min(12, GRAPHICS_PROFILES[preset].lights.maxDynamicLights)
        expect(scene.lights.active.size).toBe(cap)
        expect(controller.lightBudget.inUse).toBe(cap)
        EventBus.emit("gamestate", "idle")
        expect(scene.events.listenerCount("update")).toBe(baseline.updateListeners)
        expect(scene.lights.active.size).toBe(0)
        expect(controller.lightBudget.inUse).toBe(0)
        expect(scene.tweens.active.size).toBe(0)
        expect(EventBus.listenerCount("gamestate")).toBe(gameStateListeners)
    })

    it("Alto → Econômico while effects live takes their lights and tweens back, and the effects keep running", () => {
        const scene = new FakeScene()
        const controller = attachController(scene, "high")
        const blizzards = castBlizzards(scene, 3)
        expect(scene.lights.active.size).toBe(3)
        expect(scene.tweens.active.size).toBe(3)

        controller.setPreset("low")
        expect(scene.lights.active.size).toBe(0)
        expect(scene.tweens.active.size).toBe(0)
        expect(blizzards.every((blizzard) => blizzard.light === undefined && blizzard.lightTween === undefined)).toBe(true)
        expect(blizzards.every((blizzard) => blizzard.scene !== undefined && blizzard.active)).toBe(true)

        EventBus.emit("gamestate", "idle")
        expect(blizzards.every((blizzard) => blizzard.scene === undefined)).toBe(true)
        expect(scene.lights.active.size).toBe(0)
    })

    it("Econômico creates no light tweens; Alto keeps the animated lights", () => {
        const low = new FakeScene()
        attachController(low, "low")
        castBlizzards(low, 3)
        expect(low.tweens.active.size).toBe(0)
        EventBus.emit("gamestate", "idle")

        const high = new FakeScene()
        attachController(high, "high")
        castBlizzards(high, 3)
        expect(high.tweens.active.size).toBe(3)
        EventBus.emit("gamestate", "idle")
        expect(high.tweens.active.size).toBe(0)
    })
})

describe("boss aura and flash glow follow the preset", () => {
    function createBoss(scene: FakeScene) {
        const boss = Object.create(Monster.prototype) as InstanceType<typeof Monster> & FakeEmitter & { postFX: FakePostFx }
        Object.assign(boss, {
            scene,
            x: 10,
            y: 20,
            depth: 3,
            active: true,
            challengeRating: 10,
            postFX: new FakePostFx(),
            pipelineName: "Light2D",
            getPipelineName() {
                return (this as { pipelineName: string }).pipelineName
            },
            setPipeline(name: string) {
                ;(this as { pipelineName: string }).pipelineName = name
                return this
            },
            resetPipeline() {
                ;(this as { pipelineName: string }).pipelineName = "MultiPipeline"
                return this
            },
            isTinted: false,
            tintTopLeft: 0xffffff,
            setTint(color: number) {
                Object.assign(this, { isTinted: true, tintTopLeft: color })
                return this
            },
            clearTint() {
                Object.assign(this, { isTinted: false, tintTopLeft: 0xffffff })
                return this
            },
        })
        boss.addGlow(0x330033, 2)
        return boss
    }

    it("pulses in Alto, is static in Normal and absent in Econômico; switching never stacks glows or tweens", () => {
        const scene = new FakeScene()
        const controller = attachController(scene, "high")
        const boss = createBoss(scene)
        expect(boss.postFX.list).toHaveLength(1)
        expect(scene.tweens.active.size).toBe(1)

        for (let cycle = 0; cycle < 5; cycle++) {
            for (const preset of GRAPHICS_PRESETS) {
                controller.setPreset(preset)
                boss.applyGraphicsProfile(controller.profile)
                const mode = controller.profile.glow.bossAura
                expect(boss.postFX.list).toHaveLength(mode === "off" ? 0 : 1)
                expect(scene.tweens.active.size).toBe(mode === "pulse" ? 1 : 0)
                expect(boss.listenerCount("destroy")).toBe(mode === "off" ? 0 : 1)
            }
        }

        boss.removeAuraGlow()
        controller.setPreset("high")
        boss.applyGraphicsProfile(controller.profile)
        expect(boss.postFX.list).toHaveLength(0)
    })

    it("a glow flash is attached only during the flash and restores the pipeline", () => {
        const scene = new FakeScene()
        attachController(scene, "high")
        const boss = createBoss(scene)
        boss.removeAuraGlow()

        boss.glowTemporarily(0xffffff, 2, 600)
        expect(boss.postFX.list).toHaveLength(1)
        expect(boss.getPipelineName()).toBe("MultiPipeline")

        finishTweens(scene)
        expect(boss.postFX.list).toHaveLength(0)
        expect(boss.getPipelineName()).toBe("Light2D")

        for (let i = 0; i < 5; i++) boss.glowTemporarily(0xff0000, 2, 600)
        expect(boss.postFX.list).toHaveLength(1)
        expect(scene.tweens.active.size).toBe(1)
    })

    it("without post FX (Econômico in WebGL, or Canvas) the white flash is a ring drawn with Graphics that fades and is released", () => {
        for (const [preset, webgl] of [
            ["low", true],
            ["high", false],
        ] as const) {
            const scene = new FakeScene()
            attachController(scene, preset, webgl)
            const graphics: FakeGraphics[] = []
            Object.assign(scene.add, {
                graphics: () => {
                    const graphic = new FakeGraphics()
                    graphics.push(graphic)
                    return graphic
                },
            })
            const boss = createBoss(scene)

            boss.glowTemporarily(0xffffff, 2, 600)
            expect(boss.postFX.list).toHaveLength(0)
            expect(boss.getPipelineName()).toBe("Light2D")
            expect(boss.isTinted).toBe(false)
            expect(graphics).toHaveLength(1)
            // the white stroke sits on a dark outline, so it shows over any background
            expect(graphics[0].strokes.some((stroke) => stroke.color === 0xffffff && stroke.alpha > 0)).toBe(true)
            expect(graphics[0].strokes.some((stroke) => stroke.color !== 0xffffff && stroke.width > 3)).toBe(true)
            expect(graphics[0].x).toBe(boss.x)

            // a second flash replaces the first ring
            boss.glowTemporarily(0xffffff, 2, 600)
            expect(graphics).toHaveLength(2)
            expect(graphics[0].destroyed).toBe(true)
            expect(scene.tweens.active.size).toBe(1)

            finishTweens(scene)
            expect(graphics.every((graphic) => graphic.destroyed)).toBe(true)
            expect(scene.tweens.active.size).toBe(0)
            expect(boss.listenerCount("destroy")).toBe(0)

            boss.glowTemporarily(0xffffff, 2, 600)
            boss.destroy()
            expect(graphics.at(-1)!.destroyed).toBe(true)
            expect(scene.tweens.active.size).toBe(0)
        }
    })
})
