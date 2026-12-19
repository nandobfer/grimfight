import { expect, it, vi } from "vitest"
import { rockArena } from "../support/rokmoraArena"
import { ROKMORA_CONSTELLATION_DURATION_MS as duration } from "../../src/game/creature/classes/RokmoraConstellations"

it("links every consecutive pair immediately, including both charged stars", () => {
    const { rock, frame, partsOf, line } = rockArena()
    rock.landAttack()
    rock.landAttack()
    const random = vi.spyOn(Phaser.Math.RND, "weightedPick")
    for (const x of [0, 57]) {
        rock.setPosition(x, 40)
        frame(1)
        expect(partsOf("star-charge")).toHaveLength(2)
        const stars = [...partsOf("star"), ...partsOf("star-charge")]
        expect(stars).toHaveLength(8)
        expect(stars[0].x).toBe(x + 28)
        expect(stars[0].y).toBe(12)
        expect.soft(line.mock.calls).toEqual(stars.slice(1).map((p, i) => [stars[i].x, stars[i].y, p.x, p.y]))
    }
    expect(random).not.toHaveBeenCalled()
    random.mockRestore()
})

it("cycles during idle, blends both figures, reverses orbit and resets", () => {
    const { scene, rock, frame, partsOf, tweens } = rockArena()
    scene.state = "idle"
    const heal = vi.spyOn(rock, "heal")
    frame(duration)
    const orbit = tweens.filter((t) => t.config.orbit !== undefined).at(-1)!
    expect(orbit.config.orbit).toBeLessThan(0)
    Object.assign(orbit.config.targets as object, { transition: 0.4 })
    frame(0)
    expect(partsOf("archer")[0].alpha).toBeCloseTo(0.6)
    expect(partsOf("dragon")[0].alpha).toBeCloseTo(0.4)
    frame(duration * 2)
    expect(heal).not.toHaveBeenCalled()
    rock.refreshStats()
    frame(0)
    expect(partsOf("archer")[0].alpha).toBe(1)
    expect(partsOf("dragon")).toHaveLength(0)
})
