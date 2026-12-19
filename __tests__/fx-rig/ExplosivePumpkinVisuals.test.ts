import { expect, it } from "vitest"
import { readFileSync } from "node:fs"
import { explosivePumpkin as rig } from "../../assets-src/fx/explosive-pumpkin/explosive-pumpkin.fx"
import { render } from "../../scripts/fx-rig/render"

it("keeps the carved shell legible, splits at the authored frame and opens the center as the front expands", async () => {
    const { rows, json, png } = await render(rig)
    expect(png.equals(readFileSync("public/assets/particles/rig/explosive-pumpkin.png"))).toBe(true)
    expect(json.meta.anchor).toEqual({ x: 0.5, y: 0.5 })
    const phases = Object.fromEntries(rig.clip.phases.map(([name, t]) => [name, Math.ceil(t * rows.length)]))
    expect(Object.keys(phases)).toEqual(["entry", "charge", "warning", "rupture", "front", "scatter"])
    const counts = rows.map(({ rgba }) => {
        let dark = 0,
            gold = 0,
            rim = 0,
            center = 0
        for (let j = 0; j < rgba.length; j += 4) {
            if (rgba[j + 3] < 150) continue
            const radius = Math.hypot(((j / 4) % rig.width) - rig.width / 2, Math.floor(j / 4 / rig.width) - rig.height / 2)
            if (radius < 24) center++
            if (radius > 85) rim++
            if (rgba[j] < 130) dark++
            if (rgba[j] > 220 && rgba[j + 1] > 100) gold++
        }
        return { dark, gold, rim, center }
    })
    for (const c of counts.slice(phases.charge, phases.rupture)) {
        expect(c.dark).toBeGreaterThan(50)
        expect(c.gold).toBeGreaterThan(70)
        expect(c.rim).toBe(0)
    }
    expect(Math.max(...counts.slice(phases.front, phases.scatter).map((c) => c.rim))).toBeGreaterThan(500)
    expect(counts[phases.scatter].center).toBeLessThan(counts[phases.rupture].center)
    expect(counts.at(-1)!.gold).toBeLessThan(counts[phases.scatter].gold)
}, 30000)
