import { describe, expect, it, vi } from "vitest"
import { FakeGroup, FakeScene } from "../support/fakePhaser"
import { installChainScene } from "../support/chainScene"

vi.mock("phaser", async () => (await import("../support/fakePhaser")).fakePhaserModule)
await import("../../src/game/creature/classes/Banguela")
await import("../../src/game/systems/Items/ItemRegistry")
await import("../../src/game/creature/monsters/MonsterRegistry")
const { Game } = await import("../../src/game/scenes/Game")
const { EventBus } = await import("../../src/game/tools/EventBus")
const { LudensTempestFx } = await import("../../src/game/fx/LudensTempestFx")

function setup() {
    const scene = new FakeScene()
    const { pulses } = installChainScene(scene)
    const game = Object.create(Game.prototype) as InstanceType<typeof Game>
    Object.assign(game, scene, {
        battleTimer: { reset() {} },
        applyGameSpeed() {},
        battleTimerHud: { update() {} },
        enemyTeam: Object.assign(new FakeGroup(), { reset() {} }),
        playerTeam: { reset() {}, bench: { clear() {} }, store: { shuffleInitial() {} } },
        resetProgress() {},
        buildFloor() {
            expect(scene.perRoundFx.children.size).toBe(0)
        },
    })
    const listeners = EventBus.listenerCount("gamestate")
    function burst(radius = 128) {
        new LudensTempestFx(game, 375, 190, radius)
        return pulses.at(-1)!
    }
    return { scene, game, listeners, burst }
}

describe("Ludens Tempest mana burst", () => {
    it("draws immediately, expands in place, and finishes overlapping bursts independently", () => {
        const { scene, listeners, burst } = setup()
        const first = burst()
        const second = burst(64)
        expect(first).toMatchObject({ x: 375, y: 190, depth: 1000, playing: "rig:fx-ludens-tempest:burst" })
        expect(second.scaleX).toBe(first.scaleX / 2)
        first.emit("animationcomplete")
        expect(first.destroyed).toBe(true)
        expect(scene.perRoundFx.getChildren()).toEqual([second])
        second.emit("animationcomplete")
        expect(scene.perRoundFx.children.size).toBe(0)
        expect(scene.tweens.active.size).toBe(0)
        expect(EventBus.listenerCount("gamestate")).toBe(listeners)
    })

    it.each(["idle", "clearFloor", "resetFloor", "gameOver", "destroy", "animationstop", "shutdown", "dispose"])(
        "releases a live burst on %s",
        (ending) => {
            const { scene, game, listeners, burst } = setup()
            const graphic = burst()
            if (ending === "dispose") game.disposeRoundResources()
            if (ending === "shutdown") scene.events.emit(ending)
            if (ending === "animationstop") graphic.emit(ending)
            if (ending === "idle") EventBus.emit("gamestate", "idle")
            if (ending === "clearFloor") game.clearFloor()
            if (ending === "resetFloor") game.resetFloor()
            if (ending === "gameOver") game.gameOver(false)
            if (ending === "destroy") graphic.destroy(true)
            expect(graphic.destroyed).toBe(true)
            expect(scene.events.listenerCount("shutdown")).toBe(0)
            expect(scene.tweens.active.size).toBe(0)
            expect(scene.perRoundFx.children.size).toBe(0)
            expect(EventBus.listenerCount("gamestate")).toBe(listeners)
            game.clearFloor()
        },
    )
})
