import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { effects } from '../../scripts/fx-rig/effects'
import { checkAtlas, render } from '../../scripts/fx-rig/render'
import { SAULO_GAS_RADIUS } from '../../src/game/creature/classes/SauloPoisonGas'
import { SAULO_GAS_ATLAS_SPAN, SAULO_GAS_ATLAS_MARGIN } from '../../src/game/fx/SauloPoisonGasGeometry'
import { EffectVisualRegistry, poisonVisuals } from '../../src/game/fx/visual/EffectVisualRegistry'

const visual = poisonVisuals.gas

it('registers one deterministic, unclipped radial atlas with transparent margin and four phases', async () => {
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
    rows.forEach(({ rect, rgba }, index) => {
        expect(rgba.equals(repeat.rows[index].rgba)).toBe(true)
        expect(Math.min(rect.x, rect.y, w - rect.x - rect.width, h - rect.y - rect.height)).toBeGreaterThan(0)
        let maxRadius = 0
        for (let y = 0; y < h; y++) {
            for (let x = 0; x < w; x++) {
                if (rgba[(y * w + x) * 4 + 3] <= 8) continue
                const distance = Math.hypot(x + 0.5 - w / 2, y + 0.5 - h / 2)
                if (distance > maxRadius) maxRadius = distance
            }
        }
        expect(maxRadius, `frame ${index} exceeds the contaminated radius`).toBeLessThanOrEqual(SAULO_GAS_RADIUS + 1)
    })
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
