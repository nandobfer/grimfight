import { readFileSync } from 'node:fs'
import sharp from 'sharp'
import { expect, it } from 'vitest'
import { itemRigs } from '../../assets-src/items/index.ts'
import { vest } from '../../assets-src/items/armor/vest.ts'
import { bramblevest } from '../../assets-src/items/armor/bramblevest.ts'
import { gargoylestoneplate } from '../../assets-src/items/armor/gargoylestoneplate.ts'
import { warmog } from '../../assets-src/items/armor/warmog.ts'
import { spiritvisage } from '../../assets-src/items/armor/spiritvisage.ts'
import { unendingdespair } from '../../assets-src/items/armor/unendingdespair.ts'
import type { Part } from '../../assets-src/items/rig/types.ts'
import { materials } from '../../assets-src/items/rig/materials.ts'
import { breastplate, collar, pauldron } from '../../assets-src/items/rig/armor.ts'
import { EQUIPPED_SIZE, ITEM_SIZE } from '../../src/game/systems/Items/ItemIconLayout.ts'

const family = { component: { vest }, completed: { bramblevest, gargoylestoneplate, warmog, spiritvisage }, artifact: { unendingdespair } }
const keys = Object.values(family).flatMap(group => Object.keys(group))
const MIN_DIFFERENCE = .15

for (const [category, group] of Object.entries(family)) {
    it.each(Object.entries(group))(`registers the authored ${category} %s`, (key, rig) => {
        expect(itemRigs[key]).toBe(rig)
        expect(rig.category).toBe(category)
        for (const part of rig.parts) expect(part.svg).not.toMatch(/undefined|NaN|Infinity|<image|href=/)
    })
}

it('publishes distinct icons', () => {
    expect(new Set(keys.map(key => readFileSync(`public/assets/items/${key}.png`, 'base64'))).size).toBe(keys.length)
})

it.each(keys)('keeps the entire %s structure inside the frame', async key => {
    const { svg, x, y, angle, scale=1 } = itemRigs[key].parts[0]
    // Rasterize beyond the viewport, so a clipped spike cannot pass as a short one.
    const source = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-10 -10 120 120" width="120" height="120">
        <defs>${materials}</defs><g transform="translate(${x} ${y}) rotate(${angle}) scale(${scale})">${svg}</g></svg>`
    const alpha = await sharp(Buffer.from(source)).extractChannel('alpha').raw().toBuffer()
    const inside = (p: number) => p >= 13 && p < 107 // padding plus the 3-unit frame
    expect(alpha.every((a,i) => a < 128 || (inside(i%120) && inside(Math.floor(i/120))))).toBe(true)
})

async function mask({ svg, x=0, y=0, angle=0, scale=1 }: Part, size: number, local: boolean) {
    const transform = local ? 'translate(50 50) scale(.9)' : `translate(${x} ${y}) rotate(${angle}) scale(${scale})`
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
    const union = new Set([...a,...b]).size
    return (2*union-a.size-b.size)/union
}

it.each([ITEM_SIZE, EQUIPPED_SIZE])('isolates torso, shoulder and collar geometry at %i px', async size => {
    for (const [svg,variant] of [
        [breastplate(31,21,54,14,5,3,'steel'),breastplate(22,15,52,17,5,0,'obsidian')],
        [pauldron(15,18,8,true,'ruby'),pauldron(34,33,11,false,'silver')],
        [collar(15,10,6,'gold'),collar(22,33,5,'steel')],
    ]) {
        const original = await mask({svg,x:30,y:50},size,true)
        const copy = await mask({svg:svg.replace(/steel|ruby|gold/g,'silver'),x:60,y:30,angle:90,scale:.75},size,true)
        expect(copy).toEqual(original)
        expect(difference(original.area,(await mask({svg:variant},size,true)).area)).toBeGreaterThan(MIN_DIFFERENCE)
    }
})

it.each([ITEM_SIZE, EQUIPPED_SIZE])('detects reuse even if the entire vest is recolored and posed differently at %i px', async size => {
    const original = vest.parts[0]
    const copy = { ...bramblevest.parts[0], svg: original.svg.replaceAll('leather', 'ruby') }
    expect(await mask(copy,size,true)).toEqual(await mask(original,size,true))
    expect(await mask(copy,size,false)).not.toEqual(await mask(original,size,false))
})

it.each([ITEM_SIZE, EQUIPPED_SIZE])('distinguishes all fifteen pairs at %i px without their glow or color', async size => {
    for (const local of [true, false]) {
        const masks = await Promise.all(keys.map(key => mask(itemRigs[key].parts[0], size, local)))
        for (const [i, maskA] of masks.entries()) {
            for (let j = i+1; j < masks.length; j++) {
                for (const part of ['area', 'edge'] as const) {
                    const a = maskA[part], b = masks[j][part]
                    expect(difference(a,b), `${keys[i]} / ${keys[j]}, ${part}, local=${local}`).toBeGreaterThan(MIN_DIFFERENCE)
                }
            }
        }
    }
})
