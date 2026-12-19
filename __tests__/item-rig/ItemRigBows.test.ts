import sharp from 'sharp'
import { expect, it } from 'vitest'
import { itemRigs } from '../../assets-src/items/index.ts'
import { materials } from '../../assets-src/items/rig/materials.ts'
import { bow } from '../../assets-src/items/rig/bows.ts'
import { arrow } from '../../assets-src/items/rig/arrows.ts'
import { string } from '../../assets-src/items/rig/strings.ts'
import { ITEM_SIZE, EQUIPPED_SIZE } from '../../src/game/systems/Items/ItemIconLayout.ts'

const keys = ['bow', 'lastwhisper', 'giantslayer', 'krakenslayer']
const MIN_DIFFERENCE = .15

it('joins both limb tips to the string and centers the shaft on the nock', () => {
    const frame = { span: 44, draw: 37, bend: 22, thickness: 12, material: 'steel', edge: 'white' } as const
    expect(string(frame)).toContain('M-44 0L0 37 44 0')
    expect(bow(frame)).toContain('44 0')
    expect(bow(frame)).toContain('scale(-1 1)')
    expect(bow({ ...frame, bend: 25 })).not.toBe(bow(frame))
    expect(bow({ ...frame, thickness: 18 })).not.toBe(bow(frame))
    const leaf = arrow(frame, 'leaf', 90, 5, 'red')
    expect(leaf).toContain('M0 37V')
    expect(leaf).not.toBe(arrow(frame, 'harpoon', 90, 5, 'red'))
})

// Isolate the equipment before the opaque background, shadow, rim and gleam.
async function silhouette(key: string, size: number, space: 'local' | 'final') {
    const { svg, x, y, angle, scale = 1 } = itemRigs[key].parts[0]
    // A shared 120-unit square fits the unrotated limbs and arrowheads beyond ±50.
    const transform = space === 'local' ? `translate(50 50) scale(${100 / 120})` : `translate(${x} ${y}) rotate(${angle}) scale(${scale})`
    const source = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="256" height="256"><defs>${materials}</defs><g transform="${transform}">${svg}</g></svg>`
    expect(source).not.toMatch(/undefined|NaN|Infinity|<image|href=/)
    const pixels = await sharp(Buffer.from(source)).resize(size).extractChannel('alpha').raw().toBuffer()
    const area = new Set<number>(), edge = new Set<number>()
    pixels.forEach((alpha, i) => { if (alpha >= 128) area.add(i) })
    for (const i of area) {
        if ([1,-1,size,-size].some(d => !area.has(i+d))) edge.add(i)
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
        const masks = await Promise.all(keys.map(key => silhouette(key, size, space)))
        for (const [i, a] of masks.entries()) {
            for (let j = i+1; j < masks.length; j++) {
                for (const part of ['area', 'edge'] as const) {
                    expect(difference(a[part], masks[j][part]), `${keys[i]} / ${keys[j]}: ${part}`).toBeGreaterThan(MIN_DIFFERENCE)
                }
            }
        }
    }
)
