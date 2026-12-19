import sharp from 'sharp'
import { expect, it } from 'vitest'
import { itemRigs } from '../../assets-src/items/index.ts'
import { dawncore } from '../../assets-src/items/relics/dawncore.ts'
import { innervatinglocket } from '../../assets-src/items/relics/innervatinglocket.ts'
import { manazane } from '../../assets-src/items/relics/manazane.ts'
import { morello } from '../../assets-src/items/relics/morello.ts'
import { materials } from '../../assets-src/items/rig/materials.ts'
import type { Part } from '../../assets-src/items/rig/types.ts'
import { EQUIPPED_SIZE, ITEM_SIZE } from '../../src/game/systems/Items/ItemIconLayout.ts'

const family = Object.entries({ morello, manazane, dawncore, innervatinglocket })
const MIN_DIFFERENCE = .15

it.each(family)('keeps the authored relic %s in its category', (key, rig) => {
    expect(itemRigs[key]).toBe(rig)
    expect(rig.category).toBe(key === 'morello' ? 'completed' : 'artifact')
    for (const part of rig.parts) expect(part.svg).not.toMatch(/undefined|NaN|Infinity|<image|href=/)
})

async function mask({ svg, x, y, angle, scale = 1 }: Part, size: number, local: boolean) {
    // Include both tips of the unrotated Manazane in the shared local window.
    const transform = local ? 'translate(50 50) scale(.8)' : `translate(${x} ${y}) rotate(${angle}) scale(${scale})`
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

function difference(a: Set<number>, b: Set<number>) {
    const union = new Set([...a, ...b]).size
    return (2 * union - a.size - b.size) / union
}

it.each([ITEM_SIZE, EQUIPPED_SIZE])('rejects a copied spindle in another pose at %i px', async size => {
    const original = manazane.parts[0]
    const copy = { ...dawncore.parts[0], svg: original.svg }
    for (const local of [true, false]) {
        const a = await mask(original, size, local), b = await mask(copy, size, local)
        if (local) expect(difference(a.area, b.area)).toBe(0)
        else expect(difference(a.area, b.area)).toBeGreaterThan(MIN_DIFFERENCE)
    }
})

it.each([ITEM_SIZE, EQUIPPED_SIZE])('separates every pair without light, color or frame at %i px', async size => {
    for (const local of [true, false]) {
        const masks = await Promise.all(family.map(([, rig]) => mask(rig.parts[0], size, local)))
        for (const [i, a] of masks.entries()) {
            for (let j = i+1; j < masks.length; j++) {
                for (const part of ['area', 'edge'] as const) {
                    const label = `${family[i][0]} / ${family[j][0]}, ${part}, local=${local}`
                    expect(difference(a[part], masks[j][part]), label).toBeGreaterThan(MIN_DIFFERENCE)
                }
            }
        }
    }
})
