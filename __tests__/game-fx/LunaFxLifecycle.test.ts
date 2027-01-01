import { expect, it, vi } from "vitest"
import { eclipseArena, setup } from "../support/lunaArena"
import Phaser from "phaser"
import { FxSprite } from "../../src/game/fx/FxSprite"
import { Luna } from "../../src/game/creature/classes/Luna"
import { ECLIPSE_SHIELD_DURATION_MS as duration } from "../../src/game/creature/classes/luna/LunaAspects"

it("playing the Eclipse atlas leaves the next gameplay draw intact", () => {
    const { scene, u } = setup("front")
    const draw = vi.mocked(Phaser.Math.RND.frac)
    draw.mockClear().mockReturnValueOnce(0.17).mockReturnValueOnce(0.83)
    expect(Phaser.Math.RND.frac()).toBe(0.17)
    const fx = new FxSprite(scene, u.x, u.y, "luna-eclipse", 1)
    fx.destroy()
    expect(Phaser.Math.RND.frac()).toBe(0.83)
    expect(draw).toHaveBeenCalledTimes(2)
})
it("keeps one sphere for a blessing after both Eclipses expire", () => {
    const { u, scene, cast, advance, addPlayer } = eclipseArena()
    cast()
    const fx = LunaProtection.live.get(u)
    advance(duration / 2)
    cast()
    const priest = addPlayer(new Luna(scene, "priest"), 100, 130)
    u.health--
    const before = u.shield
    for (let i = 0; i < 200 && u.shield === before; i++) priest.regenMana(100)
    const blessing = u.shield - before
    expect(blessing).toBeGreaterThan(0)
    advance(duration)
    expect(LunaProtection.live.get(u)).toBe(fx)
    expect(fx?.amount).toBe(blessing)
    expect(u.shield).toBe(blessing)
    u.loseShield(blessing)
    expect(fx?.active).toBe(false)
})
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
