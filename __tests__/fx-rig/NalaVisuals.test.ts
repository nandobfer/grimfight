import { expect, it } from 'vitest'
import { effects } from '../../scripts/fx-rig/effects'
import { render } from '../../scripts/fx-rig/render'
import { nalaVisuals } from '../../src/game/fx/visual/EffectVisualRegistry'

it.each(Object.values(nalaVisuals))('exports a deterministic, unclipped $id', async visual => {
    const rig = effects.find(item => item.id === visual.id)!
    expect(rig.orientation).toBe('right')
    expect(rig.clip.loop).toBe(visual !== nalaVisuals.splash)
    const { rows } = await render(rig)
    const repeat = await render(rig)
    const w = rig.width * rig.resolution, h = rig.height * rig.resolution
    expect(rows).toHaveLength(rig.clip.count)
    rows.forEach(({ rect, rgba }, i) => {
        expect(rgba.equals(repeat.rows[i].rgba)).toBe(true)
        expect(Math.min(rect.x, rect.y, w-rect.x-rect.width, h-rect.y-rect.height)).toBeGreaterThan(0)
        if (rig.clip.loop || !i) expect(rgba[(w*h/2+w/2)*4+3]).toBeGreaterThan(0)
    })
    expect(rows[0].rgba.equals(rows[Math.floor(rows.length/2)].rgba)).toBe(false)
})
