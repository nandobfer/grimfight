import "../support/skeletonRuntime"
import "../../src/game/scenes/Game"
import { expect, it } from "vitest"
import { createCombatArena } from "../support/combatArena"
import { DeathSkullFx } from "../../src/game/fx/DeathSkullFx"
import { EventBus } from "../../src/game/tools/EventBus"
import { necromancyVisuals } from "../../src/game/fx/visual/EffectVisualRegistry"

it.each(["animationcomplete", "animationstop", "idle", "destroy"])("releases the death marker on %s", (event) => {
    const { scene } = createCombatArena()
    const registered: DeathSkullFx[] = []
    Object.assign(scene, { perRoundFx: { add: (fx: DeathSkullFx) => registered.push(fx) } })
    const fx = new DeathSkullFx(scene, 5, 12, 0.75)
    expect(registered).toEqual([fx])
    const { meta, clip } = necromancyVisuals.skull.atlas(scene.textures)
    expect(clip.count / clip.fps).toBe(6 / 15)
    expect(fx).toMatchObject({ x: 5, y: 12, scaleX: 0.75 / meta.resolution, originX: 0.5, originY: 0.5 })
    if (event === "idle") EventBus.emit("gamestate", "idle")
    else if (event === "destroy") fx.destroy()
    else fx.emit(event)
    expect(fx.lifecycle.isReleased).toBe(true)
    expect(fx.active).toBe(false)
    fx.destroy()
})
