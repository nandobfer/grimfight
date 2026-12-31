import { expect, it } from "vitest"
import { readFileSync } from "node:fs"
import { lunar } from "../../assets-src/fx/parts/luna"
it.each(["eclipse", "shield", "blessing", "impact", "arcane", "arrow", "orb", "trail"])("ships the complete %s clip", (kind) => {
    const rig = lunar(kind)
    const atlas = JSON.parse(readFileSync(`public/assets/particles/rig/${rig.id}.json`, "utf8"))
    expect(atlas.meta.anchor).toEqual(rig.anchor)
    expect(atlas.animations.play).toHaveLength(rig.clip.count)
    expect(atlas.clips.play.loop).toBe(rig.clip.loop)
})
