import { readFileSync } from 'node:fs'
import sharp from 'sharp'
import { expect, it } from 'vitest'
import { itemRigs } from '../../assets-src/items/index.ts'
import { gloves } from '../../assets-src/items/gauntlets/gloves.ts'
import { thiefsgloves } from '../../assets-src/items/gauntlets/thiefsgloves.ts'
import { jeweledgauntlet } from '../../assets-src/items/gauntlets/jeweledgauntlet.ts'
import { handofjustice } from '../../assets-src/items/gauntlets/handofjustice.ts'
import { sterak } from '../../assets-src/items/gauntlets/sterak.ts'
import { seekersarmguard } from '../../assets-src/items/gauntlets/seekersarmguard.ts'
import type { Part } from '../../assets-src/items/rig/types.ts'
import { materials } from '../../assets-src/items/rig/materials.ts'
import { cuff } from '../../assets-src/items/rig/gauntlets.ts'
import { finger } from '../../assets-src/items/rig/hands.ts'
import { EQUIPPED_SIZE, ITEM_SIZE } from '../../src/game/systems/Items/ItemIconLayout.ts'

const family = { component: { gloves }, completed: { thiefsgloves, jeweledgauntlet, handofjustice, sterak }, artifact: { seekersarmguard } }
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

async function mask({ svg, x=0, y=0, angle=0, scale=1 }: Part, size: number, local: boolean) {
    const transform = local ? 'translate(50 50) scale(.54)' : `translate(${x} ${y}) rotate(${angle}) scale(${scale})`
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

it.each([ITEM_SIZE, EQUIPPED_SIZE])('isolates finger and cuff geometry at %i px', async size => {
    for (const [svg,variant] of [
        [finger(43,6,5,'leather','white'),finger(25,7,21,'leather','white')],
        [cuff(20,24,17,'leather','steel'),cuff(15,26,79,'frost','gold')],
    ]) {
        const original = await mask({svg,x:30,y:50},size,true)
        const copy = await mask({svg:svg.replaceAll('leather','ruby'),x:60,y:30,angle:90,scale:.75},size,true)
        expect(copy).toEqual(original)
        expect(difference(original.area,(await mask({svg:variant},size,true)).area)).toBeGreaterThan(MIN_DIFFERENCE)
    }
})

it.each([ITEM_SIZE, EQUIPPED_SIZE])('detects reuse even if the entire glove is recolored and posed differently at %i px', async size => {
    const original = gloves.parts[0]
    const copy = { ...thiefsgloves.parts[0], svg: original.svg.replaceAll('leather', 'ruby') }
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
