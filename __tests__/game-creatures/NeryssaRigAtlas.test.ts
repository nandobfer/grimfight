import { readFileSync } from "node:fs"
import { expect, it } from "vitest"
import { characterPortraitPath } from "../../src/game/creature/visual/CreatureRigCatalog"

it("mantém o pivô, as vistas, o disparo dos dois ataques e o retrato da sereia", () => {
    const read = (name: string) => readFileSync("public/assets/" + name)
    const atlas = JSON.parse(read("spritesheets/characters/neryssa.json").toString())
    expect(atlas.meta.feet).toEqual({ x: 32, y: 56 })
    expect(read(characterPortraitPath("neryssa")).toString("ascii", 8, 12)).toBe("WEBP")
    for (const view of ["left", "right", "up", "down"]) {
        for (const action of ["idle", "walking", "attacking1", "attacking2", "casting"]) {
            const id = `${action}_${view}`,
                frames = atlas.animations[id]
            expect(new Set(frames).size).toBeGreaterThan(1)
            if (action.startsWith("attacking")) expect(frames[atlas.clips[id].impactFrame - 1]).toBeDefined()
            for (const frame of frames) expect(atlas.frames[frame].sourceSize).toEqual({ w: 64, h: 64 })
        }
    }
})
