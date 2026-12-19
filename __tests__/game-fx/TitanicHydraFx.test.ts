import { expect, it } from "vitest"
import { FakeScene } from "../support/fakePhaser"
import { installChainScene } from "../support/chainScene"
import { TitanicHydraFx } from "../../src/game/fx/TitanicHydraFx"
import { TitanicHydraCone } from "../../src/game/systems/Items/TitanicHydraCone"

it.each(["animationcomplete", "timeout", "shutdown"])("survives floor preparation but releases the final blow on %s", (reason) => {
    const scene = new FakeScene()
    scene.state = "idle"
    const { pulses } = installChainScene(scene)
    new TitanicHydraFx(scene as never, new TitanicHydraCone({ x: 1, y: 0 }, { x: 0, y: 0 }))
    scene.events.emit("gamestate", "idle")
    scene.perRoundFx.clear(true, true)
    expect(pulses[0].active).toBe(true)
    if (reason === "timeout") scene.time.advance(500)
    else if (reason === "shutdown") scene.events.emit(reason)
    else pulses[0].emit(reason)
    expect(pulses[0].destroyed).toBe(true)
    expect(scene.time.pending).toBe(0)
    expect(scene.events.listenerCount("shutdown")).toBe(0)
})

it.each(["animationcomplete", "animationstop", "idle", "shutdown", "destroy", "timeout", "discard"])(
    "keeps a fixed cone until %s",
    (reason) => {
        const scene = new FakeScene()
        const { pulses } = installChainScene(scene)
        const victim = { x: 150, y: 110 }
        const cone = new TitanicHydraCone({ x: 180, y: 200 }, victim)
        new TitanicHydraFx(scene as never, cone)
        victim.x += 100
        const [sprite] = pulses
        expect(scene.perRoundFx.getChildren()).toEqual([sprite])
        expect(sprite).toMatchObject({ x: cone.x, y: cone.y, rotation: cone.angle, depth: 9000, playing: "rig:fx-titanic-hydra:cleave" })
        if (reason === "idle") scene.events.emit("gamestate", "idle")
        else if (reason === "shutdown") scene.events.emit(reason)
        else if (reason === "timeout") scene.time.advance(500)
        else if (reason === "discard") scene.perRoundFx.clear(true, true)
        else if (reason === "destroy") sprite.destroy()
        else sprite.emit(reason)
        expect(sprite.destroyed).toBe(true)
        expect(scene.time.pending).toBe(0)
        expect(scene.events.listenerCount("shutdown")).toBe(0)
        expect(scene.events.listenerCount("gamestate")).toBe(0)
    },
)
