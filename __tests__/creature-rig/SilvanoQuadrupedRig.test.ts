import { expect, it } from "vitest"
import { readFileSync } from "node:fs"
import { QUADRUPED_FEET, QUADRUPED_RIG } from "../../assets-src/creatures/rig/quadruped"
import { rootContact } from "../../scripts/creature-rig/skeleton"
import { CREATURE_RIGS } from "../../scripts/creature-rig/creatures"
import { RIG_DIRECTIONS, atlasFrameName, clipProblems, expandClip } from "../../scripts/creature-rig/clips"

it.each(["pastor_bear", "pastor_wolf"])("%s articulates the full quadruped at Silvano's original timing and pivot", (name) => {
    const { rig, poses, skin, timing, formOf, feet } = CREATURE_RIGS.find((entry) => entry.name === name)!
    expect(formOf).toBe("silvano")
    expect(rig.bones).toEqual(QUADRUPED_RIG.bones)
    expect(feet).toEqual(QUADRUPED_FEET)
    expect(clipProblems(skin.clips, poses, timing)).toEqual([])
    expect(poses.bite_launch.views?.side?.jaw?.rot).toBeLessThan(0)
    expect(poses.bite_launch.bones?.tail?.rot).not.toEqual(poses.bite_follow.bones?.tail?.rot)
    const atlas = JSON.parse(readFileSync(`public/assets/spritesheets/characters/${name}-rig.json`, "utf8"))
    for (const clip of skin.clips) {
        const { action, poses: frames } = expandClip(clip)
        for (const direction of RIG_DIRECTIONS) {
            frames.forEach((pose, index) => {
                expect(rootContact(rig, poses[pose], direction)).toEqual(QUADRUPED_FEET)
                const frame = atlas.frames[atlasFrameName(action, direction, index)]
                expect(frame.sourceSize).toEqual({ w: 64, h: 64 })
                expect(frame.frame.w * frame.frame.h).toBeGreaterThan(0)
            })
        }
    }
})
