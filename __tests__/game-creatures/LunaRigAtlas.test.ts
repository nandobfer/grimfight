import { expect, it } from "vitest"
import { readFileSync } from "node:fs"
import { lunarRig, trailSvg } from "../../assets-src/creatures/luna/luna.skin"
import { rootContact } from "../../scripts/creature-rig/skeleton"
import { RIG_DIRECTIONS } from "../../scripts/creature-rig/clips"
for (const name of ["luna", "luna_huntress", "luna_warrior"] as const)
    it(`${name}: all poses share feet and attack contracts`, () => {
        const { rig, skin, poses } = lunarRig(name)
        for (const pose of Object.values(poses))
            for (const dir of RIG_DIRECTIONS) expect(rootContact(rig, pose, dir)).toEqual({ x: 32, y: 56 })
        for (const clip of skin.clips.filter((c) => c.action.startsWith("attacking")))
            expect(clip.frames.filter((f) => f.impact)).toHaveLength(1)
        expect(!!skin.portrait).toBe(name === "luna")
        if (name === "luna_warrior") expect(readFileSync("assets-src/creatures/luna_warrior/trails.svg", "utf8")).toBe(trailSvg(poses))
    })
