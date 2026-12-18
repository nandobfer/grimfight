import { describe, expect, it, vi } from "vitest"
import { FakeGroup, FakeScene, FakeSprite } from "../support/fakePhaser"

vi.mock("phaser", async () => (await import("../support/fakePhaser")).fakePhaserModule)
await import("../../src/game/creature/classes/Banguela")
await import("../../src/game/systems/Items/ItemRegistry")
await import("../../src/game/creature/monsters/MonsterRegistry")
const { Game } = await import("../../src/game/scenes/Game")
const { EventBus } = await import("../../src/game/tools/EventBus")
const { LudensTempestFx } = await import("../../src/game/fx/LudensTempestFx")

class Graphic extends FakeSprite {
    clear = vi.fn().mockReturnThis()
    fillStyle = vi.fn().mockReturnThis()
    fillCircle = vi.fn().mockReturnThis()
    lineStyle = vi.fn().mockReturnThis()
    lineBetween = vi.fn().mockReturnThis()
    strokeCircle = vi.fn().mockReturnThis()
    fillTriangle = vi.fn().mockReturnThis()
}

function setup() {
    const scene = new FakeScene()
    const game = Object.create(Game.prototype) as InstanceType<typeof Game>
    Object.assign(game, scene, {
        add: { graphics: () => new Graphic(scene) },
        enemyTeam: new FakeGroup(),
        playerTeam: { bench: { clear() {} }, store: { shuffle() {} } },
        resetProgress() {},
        buildFloor() { expect(scene.perRoundFx.children.size).toBe(0) },
    })
    const listeners = EventBus.listenerCount("gamestate")
    function burst() {
        new LudensTempestFx(game, 375, 190, 128)
        const graphic = scene.perRoundFx.getChildren().at(-1) as Graphic
        const tween = scene.tweens.getTweens().at(-1)!
        return { graphic, tween }
    }
    return { scene, game, listeners, burst }
}

describe("Ludens Tempest mana burst", () => {
    it("draws immediately, expands in place, and finishes overlapping bursts independently", () => {
        const { scene, listeners, burst } = setup()
        const { graphic, tween } = burst()
        expect(graphic.fillCircle).toHaveBeenCalled()
        const second = burst()
        tween.config.targets.progress = 0.8
        tween.config.onUpdate()
        expect([graphic.x, graphic.y]).toEqual([375, 190])
        expect(graphic.strokeCircle).toHaveBeenCalledWith(0, 0, 128)
        tween.config.onComplete()
        expect(graphic.destroyed).toBe(true)
        expect(scene.perRoundFx.getChildren()).toEqual([second.graphic])
        second.tween.config.onComplete()
        expect(scene.perRoundFx.children.size).toBe(0)
        expect(scene.tweens.active.size).toBe(0)
        expect(EventBus.listenerCount("gamestate")).toBe(listeners)
    })

    it.each(["idle", "clearFloor", "gameOver", "destroy"])("releases a live burst on %s", (ending) => {
        const { scene, game, listeners, burst } = setup()
        const { graphic, tween } = burst()
        if (ending === "idle") EventBus.emit("gamestate", "idle")
        if (ending === "clearFloor") game.clearFloor()
        if (ending === "gameOver") game.gameOver(false)
        if (ending === "destroy") graphic.destroy(true)
        expect(graphic.destroyed).toBe(true)
        expect(tween.stopped).toBe(true)
        expect(scene.tweens.active.size).toBe(0)
        expect(scene.perRoundFx.children.size).toBe(0)
        expect(EventBus.listenerCount("gamestate")).toBe(listeners)
        game.clearFloor()
    })
})
