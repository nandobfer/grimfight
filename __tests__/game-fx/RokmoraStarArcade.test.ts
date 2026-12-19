import { expect, it, vi } from "vitest"
import { rockArena } from "../support/rokmoraArena"
import { Skeleton } from "../../src/game/creature/monsters/Skeleton"
import {
    ROKMORA_ARCHER_STAR_DELAY_MS as delay,
    ROKMORA_CONSTELLATION_DURATION_MS as duration,
} from "../../src/game/creature/classes/RokmoraConstellations"

// Isolate callback idempotence after visual interruption. Rokmora.browser.mjs exercises real Arcade contact.
it.each([0.5, 1.5])("keeps the locked target across transition at %f launch delays", (factor) => {
    const { scene, rock, target, addEnemy, frame, partsOf, zones, events, overlaps } = rockArena()
    const other = addEnemy(new Skeleton(scene, "skeleton"), 100, 0)
    other.update = () => {}
    const missed = vi.spyOn(other, "takeDamage")
    frame(duration - factor * delay)
    rock.landAttack()
    rock.target = other
    frame(delay)
    const [zone] = zones,
        [sprite] = partsOf("star-flight")
    expect.soft(zone.body!.setCircle).toHaveBeenCalledWith(zone.width / 2)
    expect(zone.width).toBe(18)
    const v = zone.body!.velocity
    expect(Math.hypot(v.x, v.y)).toBeCloseTo(500)
    expect(sprite.rotation).toBeCloseTo(Math.atan2(v.y, v.x))
    zone.setPosition(zone.x + v.x / 60, zone.y + v.y / 60)
    events.emit("postupdate")
    expect([sprite.x, sprite.y]).toEqual([zone.x, zone.y])
    frame(delay)
    expect(sprite.active).toBe(true)
    const hits = overlaps.filter((o) => o.projectile === zone)
    expect(hits).toHaveLength(1)
    expect(Object.is(hits[0].group, target)).toBe(true)
    const hurt = vi.spyOn(target, "takeDamage"),
        onHit = vi.spyOn(rock, "onHit")
    sprite.destroy()
    hits[0].callback(zone, target)
    hits[0].callback(zone, target)
    expect(hurt).toHaveBeenCalledTimes(1)
    expect(onHit).toHaveBeenCalledExactlyOnceWith(target)
    expect(missed).not.toHaveBeenCalled()
    expect(zone.active).toBe(false)
})
