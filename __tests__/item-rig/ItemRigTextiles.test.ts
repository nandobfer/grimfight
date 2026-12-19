import { readFileSync } from 'node:fs'
import sharp from 'sharp'
import { expect, it } from 'vitest'
import { itemRigs } from '../../assets-src/items/index.ts'
import { cloak } from '../../assets-src/items/textiles/cloak.ts'
import { belt } from '../../assets-src/items/textiles/belt.ts'
import { nightedge } from '../../assets-src/items/textiles/nightedge.ts'
import { quicksilver } from '../../assets-src/items/textiles/quicksilver.ts'
import { rabadon } from '../../assets-src/items/textiles/rabadon.ts'
import { sunfire } from '../../assets-src/items/textiles/sunfire.ts'
import type { Part } from '../../assets-src/items/rig/types.ts'
import { materials } from '../../assets-src/items/rig/materials.ts'
import { band, fold, hood } from '../../assets-src/items/rig/textiles.ts'
import { buckle } from '../../assets-src/items/rig/textileDetails.ts'
import { lighting } from '../../assets-src/items/rig/lighting.ts'
import { EQUIPPED_SIZE, ITEM_SIZE } from '../../src/game/systems/Items/ItemIconLayout.ts'

const family = { component: { cloak, belt }, completed: { nightedge, quicksilver, rabadon, sunfire } }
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
    const art = itemRigs[key].parts.map(({svg,x=0,y=0,angle=0,scale=1}) =>
        `<g transform="translate(${x} ${y}) rotate(${angle}) scale(${scale})">${svg}</g>`).join('')
    const source = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-10 -10 120 120" width="120" height="120">
        <defs>${materials}${lighting}</defs>${art}</svg>`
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

it.each([ITEM_SIZE, EQUIPPED_SIZE])('isolates cloth and fittings at %i px', async size => {
    for (const [svg,variant] of [
        [fold(22,46,14,8,'white','black'),fold(-25,43,11,-10,'white','black')],
        [hood(19,21),hood(30,36)], [buckle(15,17),buckle(28,10)],
        [band(36,22,20,9,'marine'),band(39,-15,17,0,'leather')],
    ]) {
        const original = await mask({svg,x:30,y:50},size,true)
        const copy = await mask({svg:svg.replace(/steel|ruby|gold/g,'silver'),x:60,y:30,angle:90,scale:.75},size,true)
        expect(copy).toEqual(original)
        const other = await mask({svg:variant},size,true)
        for (const part of ['area','edge'] as const) expect(difference(original[part],other[part])).toBeGreaterThan(MIN_DIFFERENCE)
    }
})

async function silhouettes(body: Part, size: number) {
    return {local: await mask(body,size,true), posed: await mask(body,size,false)}
}

type Silhouettes = Awaited<ReturnType<typeof silhouettes>>
function distinct(a: Silhouettes, b: Silhouettes) {
    return (['local','posed'] as const).every(view =>
        (['area','edge'] as const).every(part => difference(a[view][part], b[view][part]) > MIN_DIFFERENCE))
}

it.each([ITEM_SIZE, EQUIPPED_SIZE])('rejects a recolored cape in another pose at %i px', async size => {
    const original = cloak.parts[0]
    const copy = { ...original, angle:95, scale:.8, svg: original.svg.replaceAll('gold', 'ruby') }
    const a = await silhouettes(original,size), b = await silhouettes(copy,size)
    expect(a.local).toEqual(b.local)
    for (const part of ['area','edge'] as const) expect(difference(a.posed[part],b.posed[part])).toBeGreaterThan(MIN_DIFFERENCE)
    expect(distinct(a,b)).toBe(false)
})

it.each([ITEM_SIZE, EQUIPPED_SIZE])('distinguishes all fifteen pairs at %i px without their glow or color', async size => {
    const masks = await Promise.all(keys.map(key => silhouettes(itemRigs[key].parts[0], size)))
    for (const [i, maskA] of masks.entries()) {
        for (let j = i+1; j < masks.length; j++) {
            expect(distinct(maskA,masks[j]), `${keys[i]} / ${keys[j]}`).toBe(true)
        }
    }
})
