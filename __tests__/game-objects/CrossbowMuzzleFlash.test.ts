import { describe, expect, it } from "vitest"
import { EventEmitter } from "node:events"
import { CROSSBOW_MUZZLE_FLASH_MS, CrossbowMuzzleFlash, type CrossbowMuzzleFlashScene } from "../../src/game/fx/CrossbowMuzzleFlash"

class FakeGraphics extends EventEmitter {
    x = 0
    y = 0
    rotation = 0
    depth = 0
    active = true
    draws = 0
    setPosition(x: number, y: number) {
        this.x = x
        this.y = y
        return this
    }
    setRotation(value: number) {
        this.rotation = value
        return this
    }
    setDepth(value: number) {
        this.depth = value
        return this
    }
    clear() {
        this.draws += 1
        return this
    }
    fillStyle() {
        return this
    }
    fillCircle() {
        return this
    }
    lineStyle() {
        return this
    }
    lineBetween() {
        return this
    }
    destroy() {
        if (!this.active) return
        this.active = false
        this.emit("destroy")
        this.removeAllListeners()
    }
}

interface FakeTween {
    config: { duration: number; onUpdate: () => void; onComplete: () => void; targets: { value: number } }
    stopped: boolean
    stop(): void
}

function fakeScene() {
    const graphics: FakeGraphics[] = []
    const tweens: FakeTween[] = []
    const removed: FakeTween[] = []
    const round = new Set<unknown>()
    const scene = {
        add: {
            graphics: () => {
                const graphic = new FakeGraphics()
                graphics.push(graphic)
                return graphic
            },
        },
        tweens: {
            add: (config: FakeTween["config"]) => {
                const tween: FakeTween = {
                    config,
                    stopped: false,
                    stop() {
                        this.stopped = true
                    },
                }
                tweens.push(tween)
                return tween
            },
            remove: (tween: FakeTween) => removed.push(tween),
        },
        perRoundFx: { add: (child: unknown) => round.add(child) },
    }
    return { scene: scene as unknown as CrossbowMuzzleFlashScene, graphics, tweens, removed, round }
}

describe("crossbow shot flash", () => {
    it("is drawn at the crossbow, pointing at the shot, above the shooter and owned by the round", () => {
        const { scene, graphics, round } = fakeScene()
        const flash = new CrossbowMuzzleFlash(scene, 121, 183, Math.PI / 4, 40)
        expect(graphics).toHaveLength(1)
        expect({ x: graphics[0].x, y: graphics[0].y, rotation: graphics[0].rotation, depth: graphics[0].depth }).toEqual({ x: 121, y: 183, rotation: Math.PI / 4, depth: 40 })
        expect(graphics[0].draws).toBeGreaterThan(0)
        expect(round.has(flash.graphic)).toBe(true)
    })

    it("fades and releases its graphic and tween when it ends", () => {
        const { scene, graphics, tweens } = fakeScene()
        const flash = new CrossbowMuzzleFlash(scene, 0, 0, 0, 1, true)
        expect(tweens[0].config.duration).toBe(CROSSBOW_MUZZLE_FLASH_MS)
        const draws = graphics[0].draws
        tweens[0].config.targets.value = 0.5
        tweens[0].config.onUpdate()
        expect(graphics[0].draws).toBeGreaterThan(draws)
        tweens[0].config.onComplete()
        expect(flash.active).toBe(false)
        expect(graphics[0].listenerCount("destroy")).toBe(0)
    })

    it("stops its tween when a floor cleanup destroys the graphic first", () => {
        const { scene, graphics, tweens, removed } = fakeScene()
        new CrossbowMuzzleFlash(scene, 0, 0, 0, 1)
        graphics[0].destroy()
        expect(tweens[0].stopped).toBe(true)
        expect(removed).toContain(tweens[0])
    })
})
