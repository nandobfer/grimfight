import sharp from 'sharp'
import { expect, it } from 'vitest'
import { itemRigs } from '../../assets-src/items/index.ts'
import { materials } from '../../assets-src/items/rig/materials.ts'
import type { ItemRig } from '../../assets-src/items/rig/types.ts'
import { readFileSync } from 'node:fs'
import { ITEM_SIZE, EQUIPPED_SIZE } from '../../src/game/systems/Items/ItemIconLayout.ts'

const keys = ['rod', 'archangelstaff', 'voidstaff', 'ludenstempest']
const MIN_DIFFERENCE = .15

it('publishes four distinct icons', () => {
    const images = keys.map(key => readFileSync(`public/assets/items/${key}.png`, 'base64'))
    expect(new Set(images).size).toBe(keys.length)
})

// Isolate the equipment before the opaque background, shadow, rim and gleam.
async function silhouette({ parts }: ItemRig, size: number, space: 'local' | 'final') {
    // Compare only the head in a common socket frame, then the assembled weapon in its actual pose.
    const svg = space === 'local' ? `<g transform="translate(50 78) scale(1.35)">${parts[1].svg}</g>` :
        parts.slice(0,2).map(({x,y,angle,scale=1,svg}) =>
            `<g transform="translate(${x} ${y}) rotate(${angle}) scale(${scale})">${svg}</g>`).join('')
    const source = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="256" height="256"><defs>${materials}</defs>${svg}</svg>`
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
        const masks = await Promise.all(keys.map(key => silhouette(itemRigs[key], size, space)))
        for (const [i, a] of masks.entries()) {
            for (let j = i+1; j < masks.length; j++) {
                for (const part of ['area', 'edge'] as const) {
                    expect(difference(a[part], masks[j][part]), `${keys[i]} / ${keys[j]}: ${part}`).toBeGreaterThan(MIN_DIFFERENCE)
                }
            }
        }
    }
)

it.each([ITEM_SIZE, EQUIPPED_SIZE])('detects a copied head in a different pose at %i px', async size => {
    const original = itemRigs.rod
    const target = itemRigs.voidstaff
    const copy = { ...target, parts: [target.parts[0], { ...target.parts[1], svg: original.parts[1].svg }] }
    const local = await silhouette(original, size, 'local')
    expect(await silhouette(copy, size, 'local')).toEqual(local)
    expect(await silhouette(copy, size, 'final')).not.toEqual(await silhouette(original, size, 'final'))
})
