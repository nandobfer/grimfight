import { expect, it, vi } from "vitest"
import { freezingNova as rig } from "../../assets-src/fx/freezing-nova/freezing-nova.fx"
import { checkAtlas, render } from "../../scripts/fx-rig/render"
import { compose } from "../../scripts/fx-rig/compose"
import { NOVA_FRONT_RATIO } from "../../src/game/fx/NovaGeometry"

it("keeps a continuous bright crest registered before trimming, with a clear center", async () => {
    const random = vi.spyOn(Math, "random")
    try {
        const frame = compose(rig, 1)
        compose(rig, 0)
        expect(compose(rig, 1) === frame).toBe(true)
        expect(random).not.toHaveBeenCalled()
    } finally {
        random.mockRestore()
    }
    const atlas = await render(rig)
    await checkAtlas(`public/assets/particles/rig/${rig.id}`, atlas)
    expect(atlas.json.meta).toMatchObject({ orientation: "radial", anchor: { x: 0.5, y: 0.5 }, uniqueFrames: rig.clip.count })
    const width = rig.width * rig.resolution
    for (const { rgba } of atlas.rows) {
        for (let i = 0; i < 72; i++) {
            const angle = (i * Math.PI) / 36
            const alpha = (r: number) => {
                const x = Math.floor(width / 2 + r * Math.cos(angle)),
                    y = Math.floor(width / 2 + r * Math.sin(angle))
                return rgba[(y * width + x) * 4 + 3]
            }
            expect(alpha(width * NOVA_FRONT_RATIO)).toBeGreaterThan(175)
            expect(alpha(width * 0.2)).toBe(0)
            expect(alpha(width * 0.48)).toBe(0)
        }
    }
}, 20000)
