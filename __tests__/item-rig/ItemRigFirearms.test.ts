import sharp from 'sharp'
import { expect, it } from 'vitest'
import { itemRigs } from '../../assets-src/items/index.ts'
import { materials } from '../../assets-src/items/rig/materials.ts'
import { barrel, muzzle } from '../../assets-src/items/rig/firearms.ts'
import type { Part } from '../../assets-src/items/rig/types.ts'
import { ITEM_SIZE, EQUIPPED_SIZE } from '../../src/game/systems/Items/ItemIconLayout.ts'

const keys = ['goldcollector', 'rapidfirecannon', 'hextechgunblade']
const MIN_DIFFERENCE = .15

it('varies bore, flare and barrel length independently', () => {
    expect(muzzle(12,15,3,'gold')).toContain('rx="9" ry="12"')
    expect(barrel(35,5,12,'steel')).toContain('M0 -5L35 -12V12L0 5Z')
    expect(barrel(50,5,5,'steel')).toContain('M0 -5L50 -5V5L0 5Z')
})

it.each([8, 9, 9.99])('keeps the dark opening visible with a thick rim of %s', rim => {
    const svg = muzzle(12, 10, rim, 'steel')
    const opening = svg.match(/<ellipse [^>]*cy="([^"]+)"[^>]*ry="([^"]+)"[^>]*>/)
    const radius = Number(opening?.[2])
    expect(radius).toBeGreaterThan(0)
    expect(Number(opening?.[1])).toBeLessThan(10 - rim)
})

// Isolate the equipment before the opaque background, shadow, rim and gleam.
async function silhouette({ svg, x, y, angle, scale = 1 }: Part, size: number, space: 'local' | 'final') {
    // The longest unrotated blade extends to x=58.
    const transform = space === 'local' ? `translate(50 50) scale(${100 / 120})` : `translate(${x} ${y}) rotate(${angle}) scale(${scale})`
    const source = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="256" height="256"><defs>${materials}</defs><g transform="${transform}">${svg}</g></svg>`
    expect(source).not.toMatch(/undefined|NaN|Infinity|<image|href=/)
    const pixels = await sharp(Buffer.from(source)).resize(size).extractChannel('alpha').raw().toBuffer()
    const area = new Set<number>(), edge = new Set<number>()
    pixels.forEach((alpha, i) => { if (alpha >= 128) area.add(i) })
    for (const i of area) {
        if (i%size === 0 || i%size === size-1 || [1,-1,size,-size].some(d => !area.has(i+d))) edge.add(i)
    }
    expect(area.size).toBeGreaterThan(0)
    return { area, edge }
}

function difference(a: Set<number>, b: Set<number>) {
    const union = new Set([...a, ...b]).size
    return (2 * union - a.size - b.size) / union
}

it.each([['final', ITEM_SIZE], ['final', EQUIPPED_SIZE], ['local', ITEM_SIZE], ['local', EQUIPPED_SIZE]] as const)(
    'distinguishes every pair by %s area and outline at %i px', async (space, size) => {
        const masks = await Promise.all(keys.map(key => silhouette(itemRigs[key].parts[0], size, space)))
        for (const [i, a] of masks.entries()) {
            for (let j = i+1; j < masks.length; j++) {
                for (const part of ['area', 'edge'] as const) {
                    expect(difference(a[part], masks[j][part]), `${keys[i]} / ${keys[j]}: ${part}`).toBeGreaterThan(MIN_DIFFERENCE)
                }
            }
        }
    }
)

it.each([ITEM_SIZE, EQUIPPED_SIZE])('detects a copied barrel in a different pose at %i px', async size => {
    const original = itemRigs.goldcollector.parts[0]
    const copy = { ...itemRigs.hextechgunblade.parts[0], svg: original.svg }
    const local = await silhouette(original, size, 'local')
    expect(await silhouette(copy, size, 'local')).toEqual(local)
    expect(await silhouette(copy, size, 'final')).not.toEqual(await silhouette(original, size, 'final'))
})
