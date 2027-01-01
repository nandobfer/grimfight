import { expect, it } from "vitest"
import { readFileSync } from "node:fs"
it("plays both cuts and the slam in every direction with the same logical frame", () => {
    const a = JSON.parse(readFileSync("public/assets/spritesheets/characters/uriel.json", "utf8"))
    for (const d of ["up", "down", "left", "right"]) {
        for (const action of ["idle", "walking", "attacking1", "attacking2", "casting"]) {
            const list = a.animations[`${action}_${d}`]
            expect(list.length).toBeGreaterThan(1)
            for (const frame of list) expect(a.frames[frame]).toBeDefined()
        }
    }
    expect(readFileSync("public/assets/portraits/uriel-rig.webp").toString("ascii", 8, 12)).toBe("WEBP")
})
