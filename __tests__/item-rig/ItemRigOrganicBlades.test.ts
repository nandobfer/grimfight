import sharp from 'sharp'
import { expect, it } from 'vitest'
import { itemRigs } from '../../assets-src/items/index.ts'
import { dragonclaw } from '../../assets-src/items/organicBlades/dragonclaw.ts'
import { nashor } from '../../assets-src/items/organicBlades/nashor.ts'
import { prowlersclaw } from '../../assets-src/items/organicBlades/prowlersclaw.ts'
import { materials } from '../../assets-src/items/rig/materials.ts'
import { lighting } from '../../assets-src/items/rig/lighting.ts'
import { frame } from '../../assets-src/items/rig/frames.ts'
import type { Part } from '../../assets-src/items/rig/types.ts'
import { EQUIPPED_SIZE, ITEM_SIZE } from '../../src/game/systems/Items/ItemIconLayout.ts'

const family = { dragonclaw, nashor, prowlersclaw }
const MIN_DIFFERENCE = .15
const MAX_LIGHT_COVERAGE = .1
const OPAQUE = 128

function alpha({svg,x=0,y=0,angle=0,scale=1}: Part, size:number, padding=0) {
    const span = 100 + 2*padding
    const source = `<svg xmlns="http://www.w3.org/2000/svg" width="360" height="360" viewBox="-${padding} -${padding} ${span} ${span}">
        <defs>${materials}${lighting}</defs><g transform="translate(${x} ${y}) rotate(${angle}) scale(${scale})">${svg}</g></svg>`
    return sharp(Buffer.from(source)).resize(size).extractChannel('alpha').raw().toBuffer()
}

it.each(Object.entries(family))('registers and frames the physical structure of %s', async (key,rig) => {
    expect(itemRigs[key]).toBe(rig)
    expect(rig.category).toBe(key === 'prowlersclaw' ? 'artifact' : 'completed')
    for (const {svg} of rig.parts) expect(svg).not.toMatch(/<image|href=|undefined|Infinity|NaN/)
    const [{svg,...pose}, ...lights] = rig.parts
    expect(svg).not.toMatch(/url\(#(?:star|blur)\)/)
    expect(svg).not.toContain(`translate(${pose.x} ${pose.y})`)
    expect(lights.length).toBeGreaterThan(0)
    for (const {svg:glow,...placement} of lights) {
        expect(placement).toEqual(pose)
        expect(glow).toContain('url(#star)')
        const pixels = await alpha({svg:glow,...placement},100)
        expect(pixels.filter(a=>a>=OPAQUE).length / pixels.length).toBeLessThan(MAX_LIGHT_COVERAGE)
    }
    const body = await alpha(rig.parts[0],120,10)
    const rim = await alpha({svg:frame(rig.category)},120,10)
    const outside = (v:number) => v<13 || v>=107
    const cut = body.findIndex((a,i)=>a>=OPAQUE && (outside(i%120) || outside(Math.floor(i/120)) || rim[i]>=OPAQUE))
    expect(cut,`clipped at ${cut%120-10},${Math.floor(cut/120)-10}`).toBe(-1)
})

async function mask(part:Part,size:number,local:boolean) {
    // Same root and scale, including the longest tip and the hanging ring.
    const pixels = await alpha(local ? {svg:part.svg,x:50,y:68,scale:.78} : part,size)
    const area = new Set<number>(), edge = new Set<number>()
    pixels.forEach((a,i)=>{ if(a>=OPAQUE) area.add(i) })
    expect(area.size).toBeGreaterThan(0)
    for (const i of area) {
        if (i%size===0 || i%size===size-1 || [1,-1,size,-size].some(d=>!area.has(i+d))) edge.add(i)
    }
    return {area,edge}
}

async function separation(a:Part,b:Part,size:number) {
    const distances:number[] = []
    for (const local of [true,false]) {
        const [left,right] = await Promise.all([mask(a,size,local),mask(b,size,local)])
        for (const channel of ['area','edge'] as const) {
            const x=left[channel], y=right[channel]
            const union = new Set([...x,...y]).size
            distances.push((2*union-x.size-y.size)/union)
        }
    }
    return Math.min(...distances)
}

for (const size of [ITEM_SIZE,EQUIPPED_SIZE]) {
    const keys = Object.keys(family)
    for (const [i,a] of keys.entries()) for (const b of keys.slice(i+1)) {
        it(`distinguishes ${a} and ${b} locally and posed at ${size}px`,async()=>{
            const distance = await separation(itemRigs[a].parts[0],itemRigs[b].parts[0],size)
            if (process.env.REVIEW) console.log(a,b,size,distance)
            expect(distance).toBeGreaterThan(MIN_DIFFERENCE)
        })
    }
    it(`rejects a recolored and rotated tooth at ${size}px`,async()=>{
        const body = nashor.parts[0]
        const copy = {...body,svg:body.svg.replaceAll('gold','steel'),x:35,angle:45}
        expect(await mask(copy,size,true)).toEqual(await mask(body,size,true))
        expect(await mask(copy,size,false)).not.toEqual(await mask(body,size,false))
        expect(await separation(body,copy,size)).toBe(0)
    })
}
