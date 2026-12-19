import { projectileScene, Zone } from "../support/projectileArcade"
import { expect, it } from "vitest"
import atlas from "../../public/assets/particles/rig/arrow.json"
import type { Creature } from "../../src/game/creature/Creature"
import { Arrow } from "../../src/game/objects/Projectile/Arrow"

function arcadeScene(webgl = true) {
    return projectileScene("fx-arrow", atlas, webgl)
}

it("can fly without WebGL pipelines", () => {
    const { scene, world } = arcadeScene(false)
    const owner = { getEnemyTeam: () => ({}) } as unknown as Creature
    const arrow = new Arrow(scene, 100, 200, owner).fireAtAngle(0, 100, 200)
    expect(arrow.visible && arrow.anims.isPlaying).toBe(true)
    arrow.destroy()
    world.destroy()
})

it.each([
    ["basic", -8],
    ["piercing", -24],
] as const)("preserves grazing hits and misses across %s flight frames", (variant, offset) => {
    const { scene, world } = arcadeScene()
    const owner = { getEnemyTeam: () => ({}) } as unknown as Creature
    const arrow = new Arrow(scene, 100, 200, owner, variant).fireAtAngle(0, 100, 200)
    const target = new Zone(scene, 0, 0, 1, 1)
    world.enable(target)
    const delta = 1000 / 60
    const frames = new Set<string>()
    try {
        expect(arrow.getPipelineName()).toBe("Light2D")
        for (let i = 1; i <= Math.ceil(atlas.clips.play.duration / delta) + 1; i++) {
            arrow.preUpdate(i * delta, delta)
            world.update(i * delta, delta)
            world.postUpdate()
            frames.add(arrow.frame.name)
            expect(arrow.getPipelineName()).toBe("Light2D")
            // Arcade rounds both half-widths down to zero. Probe the measured legacy
            // line, never the current body center (which would hide any drift).
            for (const distance of [-0.51, -0.49, 0.49, 0.51]) {
                for (const [dx, dy] of [
                    [0, distance],
                    [distance, 0],
                ]) {
                    target.body!.reset(arrow.x + dx, 200 + offset + dy)
                    expect(world.overlap(arrow, target), `${arrow.frame.name} at ${dx},${dy}`).toBe(Math.abs(distance) < 0.5)
                }
            }
        }
        expect(frames).toEqual(new Set(atlas.animations.play))
    } finally {
        arrow.destroy()
        target.destroy()
        world.destroy()
    }
})
