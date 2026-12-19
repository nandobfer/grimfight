import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { effects } from '../../scripts/fx-rig/effects'
import { compose } from '../../scripts/fx-rig/compose'
import { checkAtlas, render } from '../../scripts/fx-rig/render'
import { SAULO_GAS_RADIUS } from '../../src/game/creature/classes/SauloPoisonGas'
import { SAULO_GAS_ATLAS_SPAN, SAULO_GAS_ATLAS_MARGIN } from '../../src/game/fx/SauloPoisonGasGeometry'
import { EffectVisualRegistry, poisonVisuals } from '../../src/game/fx/visual/EffectVisualRegistry'

const visual = poisonVisuals.gas

// Two offline renders with turbulence and blur can exceed the default timeout on shared CPUs.
it('registers one deterministic, unclipped radial atlas with transparent margin and four phases', { timeout: 60000 }, async () => {
    const rig = effects.find(item => item.id === visual.id)!
    expect(new Set(effects.map(item => item.id)).size).toBe(effects.length)
    expect(EffectVisualRegistry.get(visual.textureKey)).toBe(visual)
    expect(rig.orientation).toBe('radial')
    expect(rig.clip.loop).toBe(false)
    expect(rig.anchor).toEqual({ x: 0.5, y: 0.5 })
    expect(rig.width).toBe(SAULO_GAS_ATLAS_SPAN)
    expect(rig.height).toBe(SAULO_GAS_ATLAS_SPAN)
    expect(rig.width).toBeGreaterThanOrEqual(SAULO_GAS_RADIUS * 2 + SAULO_GAS_ATLAS_MARGIN * 2)
    expect(rig.clip.phases.map(([name]) => name)).toEqual(['emission', 'expansion', 'hold', 'dissipation'])
    expect(rig.clip.phases.map(([, at]) => at)).toEqual([...rig.clip.phases.map(([, at]) => at)].sort((a, b) => a - b))

    const atlas = await render(rig)
    const repeat = await render(rig)
    const { rows, json } = atlas
    expect(rows).toHaveLength(rig.clip.count)
    await checkAtlas(`public/assets/particles/rig/${visual.id}`, atlas)
    const w = rig.width * rig.resolution, h = rig.height * rig.resolution
    const mass: number[] = []
    rows.forEach(({ rect, rgba }, index) => {
        expect(compose(rig, index)).not.toMatch(/<circle\b|\bstroke=|gasEdge|gasPool/)
        if (index) expect(rgba.equals(rows[index - 1].rgba)).toBe(false)
        expect(rgba.equals(repeat.rows[index].rgba)).toBe(true)
        expect(Math.min(rect.x, rect.y, w - rect.x - rect.width, h - rect.y - rect.height)).toBeGreaterThan(0)
        let maxRadius = 0
        const sectors = Array<number>(8).fill(0)
        const bands = [0, 0, 0], counts = [0, 0, 0]
        for (let y = 0; y < h; y++) {
            for (let x = 0; x < w; x++) {
                const alpha = rgba[(y * w + x) * 4 + 3]
                const dx = x + .5 - w / 2, dy = y + .5 - h / 2
                const distance = Math.hypot(dx, dy) / rig.resolution
                const fraction = distance / SAULO_GAS_RADIUS
                const band = fraction < .5 ? 0 : fraction < .8 ? 1 : 2
                bands[band] += alpha
                counts[band]++
                sectors[Math.floor(Math.atan2(dy, dx) * 4 / Math.PI) + 4] += alpha
                if (alpha <= 8) continue
                if (distance > maxRadius) maxRadius = distance
            }
        }
        expect(maxRadius, `frame ${index} exceeds the contaminated radius`).toBeLessThanOrEqual(SAULO_GAS_RADIUS + 1)
        // Require translucent vapor throughout the outer band in every direction.
        const rim = SAULO_GAS_RADIUS * rig.resolution
        for (let i = 0; i < Math.ceil(2 * Math.PI * rim); i++) {
            const angle = i / rim
            for (const fraction of [.85, .9, .95]) {
                const x = Math.floor(w / 2 + Math.cos(angle) * fraction * rim)
                const y = Math.floor(h / 2 + Math.sin(angle) * fraction * rim)
                expect(rgba[(y * w + x) * 4 + 3], `frame ${index}, direction ${i}, radius ${fraction}`).toBeGreaterThanOrEqual(12)
            }
        }
        const [core, middle, fringe] = bands.map((value, i) => value / counts[i])
        expect(core).toBeGreaterThan(middle)
        expect(middle).toBeGreaterThan(fringe)
        expect(Math.max(...sectors)).toBeGreaterThan(1.2 * Math.min(...sectors))
        mass.push(bands.reduce((a, b) => a + b))
    })
    const fade = rig.clip.phases.find(([name]) => name === 'dissipation')![1]
    for (let i = Math.ceil(rows.length * fade); i < rows.length; i++) expect(mass[i]).toBeLessThan(mass[i-1])
    expect(mass.at(-1)!).toBeGreaterThan(.1 * Math.max(...mass))
    const centerAlpha = (index: number) => rows[index].rgba[(Math.floor(h / 2) * w + Math.floor(w / 2)) * 4 + 3]
    expect(centerAlpha(0)).toBeGreaterThan(0)
    expect(centerAlpha(Math.floor(rows.length / 2))).toBeGreaterThan(0)
    expect(centerAlpha(Math.floor(rows.length / 2))).toBeLessThan(255)
    expect(rows[0].rgba.equals(rows[Math.floor(rows.length / 2)].rgba)).toBe(false)
    expect(rows[Math.floor(rows.length / 2)].rgba.equals(rows[rows.length - 1].rgba)).toBe(false)
    expect(json.animations.play[0]).toBe(visual.firstFrame)
    expect(json.clips.play.count).toBe(rig.clip.count)
})

it('matches the catalog, committed PNG/JSON and RGBA inventory', () => {
    const rig = effects.find(item => item.id === visual.id)!
    const committed = JSON.parse(readFileSync(`public/assets/particles/rig/${rig.id}.json`, 'utf8'))
    expect(committed.meta.id).toBe(rig.id)
    expect(committed.meta.logical).toEqual({ w: rig.width, h: rig.height })
    expect(committed.meta.anchor).toEqual(rig.anchor)
    expect(committed.meta.resolution).toBe(rig.resolution)
    expect(committed.animations.play).toHaveLength(rig.clip.count)
    expect(readFileSync(`public/assets/particles/rig/${rig.id}.png`).length).toBeGreaterThan(0)

    const { inventory, runtimeRgba } = JSON.parse(readFileSync('docs/evidence/gri-107/inventory.json', 'utf8'))
    const page = inventory[rig.id]
    expect(page).toBeDefined()
    expect(page.w).toBe(committed.meta.size.w)
    expect(page.h).toBe(committed.meta.size.h)
    expect(page.rgba).toBe(page.w * page.h * 4)
    expect(runtimeRgba).toBe(Object.values(inventory as Record<string, { w: number; h: number }>).reduce((sum, item) => sum + item.w * item.h * 4, 0))
})
