import { readFileSync } from 'node:fs'
import sharp from 'sharp'
import { expect, it } from 'vitest'
import { itemRigs } from '../../assets-src/items/index.ts'
import { tear } from '../../assets-src/items/crystals/tear.ts'
import { bluebuff } from '../../assets-src/items/crystals/bluebuff.ts'
import { redbuff } from '../../assets-src/items/crystals/redbuff.ts'
import { ionicspark } from '../../assets-src/items/crystals/ionicspark.ts'
import { talismanofascension } from '../../assets-src/items/crystals/talismanofascension.ts'
import { materials } from '../../assets-src/items/rig/materials.ts'
import { prism } from '../../assets-src/items/rig/crystals.ts'
import { electrode, bezel } from '../../assets-src/items/rig/mounts.ts'
import { vortex } from '../../assets-src/items/rig/energy.ts'
import { EQUIPPED_SIZE, ITEM_SIZE } from '../../src/game/systems/Items/ItemIconLayout.ts'

const family = { component: { tear }, completed: { bluebuff, redbuff, ionicspark }, artifact: { talismanofascension } }
const keys = Object.values(family).flatMap(group => Object.keys(group))
const MIN_DIFFERENCE = .15

for (const [category, group] of Object.entries(family)) {
    it.each(Object.entries(group))(`registers the authored ${category} %s`, (key, rig) => {
        expect(itemRigs[key]).toBe(rig)
        expect(rig.category).toBe(category)
        for (const part of rig.parts) expect(part.svg).not.toMatch(/undefined|NaN|Infinity|<image|href=/)
    })
}

it('keeps the highlight coordinate valid when the bevel approaches half-height', () => {
    expect(prism(14, 24, 23, 'amethyst')).toContain('L-3 1Z')
})

it('publishes five distinct icons and varies the cuts, mounts and vortex', () => {
    expect(new Set(keys.map(key => readFileSync(`public/assets/items/${key}.png`, 'base64'))).size).toBe(keys.length)
    expect(prism(14, 24, 9, 'frost')).not.toBe(prism(14, 24, 6, 'frost'))
    expect(electrode(32, 'gold')).not.toBe(electrode(24, 'gold'))
    expect(bezel(30, 8, 'gold', .9)).not.toBe(bezel(30, 6, 'gold', .9))
    expect(vortex(20, 'cyan')).not.toBe(vortex(16, 'cyan'))
})

async function mask(key: string, size: number, local: boolean) {
    const { svg, x, y, angle, scale = 1 } = itemRigs[key].parts[0]
    const transform = local ? 'translate(50 50)' : `translate(${x} ${y}) rotate(${angle}) scale(${scale})`
    const source = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="256" height="256">
        <defs>${materials}</defs><g transform="${transform}">${svg}</g></svg>`
    const pixels = await sharp(Buffer.from(source)).resize(size).extractChannel('alpha').raw().toBuffer()
    const area = new Set<number>(), edge = new Set<number>()
    pixels.forEach((alpha, i) => { if (alpha >= 128) area.add(i) })
    expect(area.size).toBeGreaterThan(0)
    for (const i of area) {
        if (i % size === 0 || i % size === size-1 || [1,-1,size,-size].some(d => !area.has(i+d))) edge.add(i)
    }
    return { area, edge }
}

it.each([ITEM_SIZE, EQUIPPED_SIZE])('distinguishes all ten pairs at %i px without their glow or color', async size => {
    for (const local of [true, false]) {
        const masks = await Promise.all(keys.map(key => mask(key, size, local)))
        for (const [i, maskA] of masks.entries()) {
            for (let j = i+1; j < masks.length; j++) {
                for (const part of ['area', 'edge'] as const) {
                    const a = maskA[part], b = masks[j][part]
                    const union = new Set([...a, ...b]).size
                    const difference = (2 * union - a.size - b.size) / union
                    expect(difference, `${keys[i]} / ${keys[j]}, ${part}, local=${local}`).toBeGreaterThan(MIN_DIFFERENCE)
                }
            }
        }
    }
})
