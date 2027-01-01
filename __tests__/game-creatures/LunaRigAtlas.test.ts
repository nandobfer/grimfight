import { expect, it } from "vitest"
import { readFileSync } from "node:fs"
import sharp from "sharp"
import { lunarRig, trails, trailSvg } from "../../assets-src/creatures/luna/luna.skin"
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

const tolerance = 1
it("each blade paints a tapered ribbon, weaker on follow-through", async () => {
    const { poses } = lunarRig("luna_warrior")
    const svg = trailSvg(poses)
    const peak = new Map<string, number>()
    for (const { id, samples, hand, pose, view, fading } of trails(poses)) {
        if (samples.length < 2) continue
        const group = svg.split(`<g id="${id}"`)[1].split("</g>")[0]
        // Measure separation between corresponding vertices on the two edges of the exported ribbon.
        const vertices = group.match(/d="M([^"]+)Z"/)![1].split(" ").map((pair) => pair.split(",").map(Number))
        const widths = vertices.slice(0, vertices.length / 2).map(([x, y], i) => {
            const [u, v] = vertices[vertices.length - i - 1]
            return Math.hypot(u - x, v - y)
        })
        expect(widths[0]).toBe(0)
        expect(widths.at(-1)).toBe(0)
        expect(Math.max(...widths)).toBeGreaterThan(3)
        const layer = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-16 -16 96 96"><g id="${id}"${group}</g></svg>`
        const alpha = await sharp(Buffer.from(layer)).extractChannel("alpha").raw().toBuffer()
        const energy = alpha.reduce((sum, a) => sum + a, 0)
        const key = view + hand + pose.slice(0, -1)
        expect(energy).toBeGreaterThan(0)
        if (fading) expect(energy).toBeLessThan(peak.get(key)!)
        else peak.set(key, energy)
    }
})
for (const name of ["luna", "luna_huntress", "luna_warrior"])
    it(`${name}: opaque pixels stay above the floor, planted through casting`, async () => {
        const path = `public/assets/spritesheets/characters/${name}-rig`
        const { frames, animations } = JSON.parse(readFileSync(path + ".json", "utf8"))
        const { data, info } = await sharp(path + ".png")
            .ensureAlpha()
            .raw()
            .toBuffer({ resolveWithObject: true })
        const planted = new Set<number>()
        for (const action of ["idle", "walking", "attacking1", "attacking2", "casting"]) {
            const left: string[] = animations[action + "_left"]
            for (const dir of RIG_DIRECTIONS) expect(animations[`${action}_${dir}`]).toHaveLength(left.length)
            for (const [i, id] of left.entries()) {
                const a = frames[id].frame
                const b = frames[animations[action + "_right"][i]].frame
                expect([a.w, a.h]).toEqual([b.w, b.h])
                if (name === "luna_warrior") {
                    const l = frames[id].spriteSourceSize,
                        r = frames[animations[action + "_right"][i]].spriteSourceSize
                    expect(l.x + r.x + a.w).toBe(64)
                    expect(l.y).toBe(r.y)
                }
                let differences = 0
                for (let y = 0; y < a.h; y++)
                    for (let x = 0; x < a.w; x++)
                        if (
                            data.readUInt32LE(4 * ((a.y + y) * info.width + a.x + x)) !==
                            data.readUInt32LE(4 * ((b.y + y) * info.width + b.x + b.w - 1 - x))
                        )
                            differences++
                expect(differences, id).toBe(0)
            }
        }
        for (const clip of Object.keys(animations))
            for (const id of animations[clip]) {
                const { frame: f, spriteSourceSize: s } = frames[id]
                if (name === "luna_warrior" && /^(attacking|casting)/.test(clip)) {
                    expect(Math.min(s.x, s.y)).toBeGreaterThan(-64)
                    expect(Math.max(s.x + f.w, s.y + f.h)).toBeLessThan(128)
                }
                let bottom = -1
                for (let y = 0; y < f.h; y++)
                    for (let x = 0; x < f.w; x++) if (data[4 * ((f.y + y) * info.width + f.x + x) + 3] >= 128) bottom = s.y + y
                expect(bottom, id).toBeLessThanOrEqual(56 + tolerance)
                if (/^(idle|casting)/.test(clip)) planted.add(bottom)
            }
        expect(planted.size).toBe(1)
        expect(Math.abs([...planted][0] - 56)).toBeLessThanOrEqual(tolerance)
    })
