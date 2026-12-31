import { it, expect } from "vitest"
import { legionEffects } from "../../assets-src/fx/legion-guard/legion.fx"
import { readFileSync } from "node:fs"
it.each(legionEffects)("exports all frames of $id", (rig) => {
    const atlas = JSON.parse(readFileSync(`public/assets/particles/rig/${rig.id}.json`, "utf8"))
    expect(atlas.animations.play).toEqual(Array.from({ length: rig.clip.count }, (_, i) => `${rig.id}-${i}`))
})
