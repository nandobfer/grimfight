import { expect, it } from "vitest"
import { bolorEffects } from "../../assets-src/fx/parts/bolor"
import { compose } from "../../scripts/fx-rig/compose"
import { readFileSync } from "node:fs"
import sharp from "sharp"

it.each(bolorEffects)("confere o atlas e a composição determinística de $id", async (rig) => {
    const path = `public/assets/particles/rig/${rig.id}`
    const data = JSON.parse(readFileSync(path + ".json", "utf8"))
    const { width, height } = await sharp(path + ".png").metadata()
    expect(data.clips.play).toMatchObject(rig.clip)
    expect(data.animations.play).toHaveLength(rig.clip.count)
    for (const [i, name] of data.animations.play.entries()) {
        const { frame } = data.frames[name]
        expect(frame.x + frame.w).toBeLessThanOrEqual(width!)
        expect(frame.y + frame.h).toBeLessThanOrEqual(height!)
        expect(compose(rig, i)).toBe(compose(rig, i))
    }
    expect(rig.clip.loop).toBe(rig.id === "bolor-cap")
})
