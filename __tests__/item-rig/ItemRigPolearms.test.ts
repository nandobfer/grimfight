import sharp from 'sharp'
import { expect, it } from 'vitest'
import { itemRigs } from '../../assets-src/items/index.ts'
import { shojin } from '../../assets-src/items/polearms/shojin.ts'
import { hullcrusher } from '../../assets-src/items/polearms/hullcrusher.ts'
import { titanichydra } from '../../assets-src/items/polearms/titanichydra.ts'
import { strikersflail } from '../../assets-src/items/polearms/strikersflail.ts'
import { materials } from '../../assets-src/items/rig/materials.ts'
import { lighting } from '../../assets-src/items/rig/lighting.ts'
import { axeWings, spearhead } from '../../assets-src/items/rig/polearms.ts'
import { hammer, flailWeight } from '../../assets-src/items/rig/impactHeads.ts'
import type { Part } from '../../assets-src/items/rig/types.ts'
import { ITEM_SIZE, EQUIPPED_SIZE } from '../../src/game/systems/Items/ItemIconLayout.ts'

const family = { shojin, hullcrusher, titanichydra, strikersflail }
const MIN_DIFFERENCE = .15
const OPAQUE = 128

function raster(parts: readonly Part[], padding = 0) {
    const extent = 100 + 2*padding
    const art = parts.map(({ svg, x=0, y=0, angle=0, scale=1 }) =>
        `<g transform="translate(${x} ${y}) rotate(${angle}) scale(${scale})">${svg}</g>`).join('')
    return sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${extent*3}" height="${extent*3}"
        viewBox="-${padding} -${padding} ${extent} ${extent}"><defs>${materials}${lighting}</defs>${art}</svg>`))
}

it.each(Object.entries(family))('registers and frames the entire authored %s', async (key, rig) => {
    expect(itemRigs[key]).toBe(rig)
    expect(rig.category).toBe(key === 'shojin' || key === 'strikersflail' ? 'completed' : 'artifact')
    for (const part of rig.parts) expect(part.svg).not.toMatch(/undefined|NaN|Infinity|<image|href=/)
    const alpha = await raster(rig.parts,10).resize(120).extractChannel('alpha').raw().toBuffer()
    const outside = (p:number) => p < 13 || p >= 107
    const clipped = alpha.findIndex((a,i) => a >= OPAQUE && (outside(i%120) || outside(Math.floor(i/120))))
    expect(clipped, `${key}: ${clipped%120-10},${Math.floor(clipped/120)-10}`).toBe(-1)
})

async function mask(part: Part, size: number, local: boolean) {
    const body = local ? {svg:part.svg,x:50,y:46,scale:.8} : part
    const pixels = await raster([body]).resize(size).extractChannel('alpha').raw().toBuffer()
    const area = new Set<number>(), edge = new Set<number>()
    pixels.forEach((a,i) => { if (a >= OPAQUE) area.add(i) })
    expect(area.size).toBeGreaterThan(0)
    for (const i of area) {
        if (i%size===0 || i%size===size-1 || [1,-1,size,-size].some(d => !area.has(i+d))) edge.add(i)
    }
    return {area,edge}
}

type Mask = Awaited<ReturnType<typeof mask>>
function separation(a: Mask, b: Mask) {
    return Math.min(...(['area','edge'] as const).map(key => {
        const union = new Set([...a[key], ...b[key]]).size
        return (2*union-a[key].size-b[key].size)/union
    }))
}

async function silhouettes(part: Part, size: number) {
    const [local, posed] = await Promise.all([mask(part,size,true), mask(part,size,false)])
    return {local, posed}
}

type Silhouettes = Awaited<ReturnType<typeof silhouettes>>
function minimumSeparation(a: Silhouettes, b: Silhouettes) {
    return Math.min(separation(a.local,b.local),separation(a.posed,b.posed))
}

for (const size of [ITEM_SIZE,EQUIPPED_SIZE]) {
    it(`distinguishes all six pairs in local and final coordinates at ${size}px`, async () => {
        const keys = Object.keys(family)
        const masks = await Promise.all(keys.map(key => silhouettes(itemRigs[key].parts[0],size)))
        for (const [i,a] of masks.entries()) {
            for (let j=i+1; j<masks.length; j++) {
                expect(minimumSeparation(a,masks[j]),`${keys[i]} / ${keys[j]}`).toBeGreaterThan(MIN_DIFFERENCE)
            }
        }
    })

    it(`rejects a recolored hammer even with a distinct pose at ${size}px`, async () => {
        const body = hullcrusher.parts[0]
        const copy = {...body,svg:body.svg.replaceAll('steel','ruby'),angle:85,scale:.65}
        const a = await silhouettes(body,size), b = await silhouettes(copy,size)
        expect(a.local).toEqual(b.local)
        expect(separation(a.posed,b.posed)).toBeGreaterThan(MIN_DIFFERENCE)
        expect(minimumSeparation(a,b)).toBe(0)
    })

    it(`separates isolated heads at ${size}px`, async () => {
        const heads = [spearhead('steel'), hammer(42,'steel'), axeWings(43,'steel'), flailWeight(22,'steel')]
        const masks = await Promise.all(heads.map(svg => mask({svg},size,true)))
        for (const [i,a] of masks.entries()) for (const b of masks.slice(i+1))
            expect(separation(a,b)).toBeGreaterThan(MIN_DIFFERENCE)
    })
}

it('connects the flail through the chain while retaining a gap below the arc', async () => {
    const size = 100
    const {area} = await mask(strikersflail.parts[0],size,false)
    const seen = new Set([26*size+32])
    for (const pixel of seen) {
        for (const offset of [1,-1,size,-size]) if (area.has(pixel+offset)) seen.add(pixel+offset)
    }
    expect(seen.has(67*size+65)).toBe(true)
    for (let y=43;y<74;y++) expect(area.has(y*size+37)).toBe(false)
})
