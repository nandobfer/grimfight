import { expect, it } from "vitest"
import { setup } from "../support/lunaArena"
import { LunaProtection } from "../../src/game/creature/classes/luna/LunaProtection"
it("follows the final physical pose until only unrelated shields remain", () => {
    const { scene, u } = setup("front")
    const initial = scene.events.listenerCount("postupdate")
    u.gainShield(30)
    LunaProtection.show(u, 10)
    const fx = LunaProtection.live.get(u)!
    LunaProtection.show(u, 5)
    expect(LunaProtection.live.get(u)).toBe(fx)
    scene.events.emit("update", 0, 16)
    u.setPosition(40, 44).setScale(2).setDepth(12)
    scene.events.emit("postupdate")
    expect([fx.x, fx.y, fx.scale, fx.depth]).toEqual([40, 44, 1, 13])
    u.emit("shield-absorbed", 15)
    expect(LunaProtection.live.has(u)).toBe(false)
    expect(scene.events.listenerCount("postupdate")).toBe(initial)
})
