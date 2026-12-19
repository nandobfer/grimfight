import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { effects } from '../../scripts/fx-rig/effects'
import { compose } from '../../scripts/fx-rig/compose'
import { checkAtlas, render } from '../../scripts/fx-rig/render'
import { SAULO_GAS_RADIUS } from '../../src/game/creature/classes/SauloPoisonGas'
import { gasFrontPlacement, SAULO_GAS_ATLAS_SPAN, SAULO_GAS_ATLAS_MARGIN } from '../../src/game/fx/SauloPoisonGasGeometry'
import { poison } from '../../assets-src/fx/parts/poison'
import { EffectVisualRegistry, poisonVisuals } from '../../src/game/fx/visual/EffectVisualRegistry'

const visual = poisonVisuals.gas

function checkGreen(rgba: Uint8Array) {
    let red=0, green=0, blue=0
    for(let i=0;i<rgba.length;i+=4){
        const alpha=rgba[i+3]
        red+=rgba[i]*alpha; green+=rgba[i+1]*alpha; blue+=rgba[i+2]*alpha
    }
    expect(green).toBeGreaterThan(3*red)
    expect(green).toBeGreaterThan(1.5*blue)
}

// Two offline renders with turbulence and blur can exceed the default timeout on shared CPUs.
it('registers one deterministic, unclipped radial atlas with transparent margin and four phases', { timeout: 60000 }, async () => {
    const rig = effects.find(item => item.id === visual.id)!
    expect(new Set(effects.map(item => item.id)).size).toBe(effects.length)
    expect(EffectVisualRegistry.get(visual.textureKey)).toBe(visual)
    expect(rig.orientation).toBe('radial')
    expect(rig.clip.loop).toBe(false)
    expect(rig.anchor).toEqual({ x: 0.5, y: 0.5 })
    expect(rig.width).toBe(SAULO_GAS_ATLAS_SPAN)
    expect(rig.height).toBe(SAULO_GAS_ATLAS_SPAN)
    expect(rig.width).toBeGreaterThanOrEqual(SAULO_GAS_RADIUS * 2 + SAULO_GAS_ATLAS_MARGIN * 2)
    expect(rig.clip.phases.map(([name]) => name)).toEqual(['emission', 'expansion', 'hold', 'dissipation'])
    expect(rig.clip.phases.map(([, at]) => at)).toEqual([...rig.clip.phases.map(([, at]) => at)].sort((a, b) => a - b))

    const atlas = await render(rig)
    const repeat = await render(rig)
    const { rows, json } = atlas
    expect(rows).toHaveLength(rig.clip.count)
    await checkAtlas(`public/assets/particles/rig/${visual.id}`, atlas)
    const w = rig.width * rig.resolution, h = rig.height * rig.resolution
    const mass: number[] = []
    rows.forEach(({ rect, rgba }, index) => {
        expect(rig.palette).toEqual(poison)
        checkGreen(rgba)
        expect(compose(rig, index)).not.toMatch(/<circle\b|<rect\b|\bstroke=|gasEdge|gasPool|#mist/)
        const reach = Array<number>(16).fill(0)
        const rim = Array<number>(72).fill(0)
        if (index) expect(rgba.equals(rows[index - 1].rgba)).toBe(false)
        expect(rgba.equals(repeat.rows[index].rgba)).toBe(true)
        expect(Math.min(rect.x, rect.y, w - rect.x - rect.width, h - rect.y - rect.height)).toBeGreaterThan(0)
        let maxRadius = 0
        const sectors = Array<number>(8).fill(0)
        const bands = [0, 0, 0], counts = [0, 0, 0]
        for (let y = 0; y < h; y++) {
            for (let x = 0; x < w; x++) {
                const alpha = rgba[(y * w + x) * 4 + 3]
                const dx = x + .5 - w / 2, dy = y + .5 - h / 2
                const distance = Math.hypot(dx, dy) / rig.resolution
                const fraction = distance / SAULO_GAS_RADIUS
                const sector = Math.floor(Math.atan2(dy,dx)*8/Math.PI)+8
                if (fraction >= .9 && fraction <= 1 && alpha >= 8) {
                    const slice = Math.floor((Math.atan2(dy,dx)/Math.PI+1)*rim.length/2)
                    rim[slice]++
                }
                if (alpha > 10) reach[sector] = Math.max(reach[sector], fraction)
                const band = fraction < .5 ? 0 : fraction < .8 ? 1 : 2
                bands[band] += alpha
                counts[band]++
                sectors[Math.floor(Math.atan2(dy, dx) * 4 / Math.PI) + 4] += alpha
                if (alpha <= 8) continue
                if (distance > maxRadius) maxRadius = distance
            }
        }
        expect(maxRadius).toBeLessThanOrEqual(SAULO_GAS_RADIUS + SAULO_GAS_ATLAS_MARGIN / 2)
        expect(Math.max(...reach)).toBeGreaterThan(.92)
        expect(Math.max(...reach)-Math.min(...reach)).toBeGreaterThan(.06)
        // Count distinct pixels, so a bright speck cannot compensate for a missing arc.
        // Five-degree slices wrap across the seam at ±π.
        const covered = rim.map(pixels => pixels >= 4 * rig.resolution ** 2)
        let gap = 0, longest = 0
        for (const present of [...covered, ...covered]) {
            gap = present ? 0 : gap + 1
            longest = Math.max(longest, gap)
        }
        expect(covered.filter(Boolean).length, `rim ${index}`).toBeGreaterThanOrEqual(54)
        expect(longest, `gap ${index}`).toBeLessThanOrEqual(7)
        const [core, middle, fringe] = bands.map((value, i) => value / counts[i])
        // A drifting bank may temporarily be denser off-center. Both inner bands must exceed the fringe.
        expect(core).toBeGreaterThan(fringe)
        // Disconnected edge fragments cannot compensate for a shrunken body.
        expect(bands[1]).toBeGreaterThan(bands[0])
        expect(middle).toBeGreaterThan(fringe)
        expect(Math.max(...sectors)).toBeGreaterThan(1.2 * Math.min(...sectors))
        mass.push(bands.reduce((a, b) => a + b))
    })
    const fade = rig.clip.phases.find(([name]) => name === 'dissipation')![1]
    for (let i = Math.ceil(rows.length * fade); i < rows.length; i++) expect(mass[i]).toBeLessThan(mass[i-1])
    expect(mass.at(-1)!).toBeGreaterThan(.1 * Math.max(...mass))
    const centerAlpha = (index: number) => rows[index].rgba[(Math.floor(h / 2) * w + Math.floor(w / 2)) * 4 + 3]
    expect(centerAlpha(0)).toBeGreaterThan(0)
    expect(centerAlpha(Math.floor(rows.length / 2))).toBeGreaterThan(0)
    expect(centerAlpha(Math.floor(rows.length / 2))).toBeLessThan(255)
    expect(rows[0].rgba.equals(rows[Math.floor(rows.length / 2)].rgba)).toBe(false)
    expect(rows[Math.floor(rows.length / 2)].rgba.equals(rows[rows.length - 1].rgba)).toBe(false)
    expect(json.animations.play[0]).toBe(visual.firstFrame)
    expect(json.clips.play.count).toBe(rig.clip.count)
})

it('lifts translucent puffs with lateral drift and dissipates them independently', {timeout:60000}, async () => {
    const rig = effects.find(item => item.id === poisonVisuals.gasFront.id)!
    const atlas = await render(rig)
    const repeat = await render(rig)
    await checkAtlas(`public/assets/particles/rig/${rig.id}`, atlas)
    expect(rig.clip.phases.map(([name])=>name)).toEqual(['emission','expansion','hold','dissipation'])
    expect(rig.anchor.y).toBeGreaterThan(.5)
    const w = rig.width * rig.resolution
    for (const [,color] of rig.defs(rig.palette).matchAll(/stop-color="(#[a-f0-9]+)"/gi)) {
        expect(Object.values(poison)).toContain(color)
    }
    const samples = atlas.rows.map(({rgba},i) => {
        checkGreen(rgba)
        // Project the uncropped pixels around the actual pivot, including sprite opacity.
        if (i / rig.clip.count < rig.clip.phases.find(([name])=>name==='dissipation')![1]) {
            for (const angle of [0,1.5,3,4.5]) {
                const pose=gasFrontPlacement(angle,0,{top:0,cellH:50,rows:5})
                let left=Infinity,right=-Infinity,legs=0,torso=0,head=0
                for(let j=0;j<rgba.length/4;j++) {
                    const a=rgba[j*4+3]*pose.alpha/255
                    const dx=(j%w+.5-w*rig.anchor.x)*pose.width/rig.resolution
                    const px=pose.offsetX+(pose.flip?-dx:dx)
                    const py=pose.offsetY+(Math.floor(j/w)+.5-rig.height*rig.resolution*rig.anchor.y)*pose.height/rig.resolution
                    if(a>.1){left=Math.min(left,px);right=Math.max(right,px)}
                    if(Math.abs(px)>10)continue
                    // Top 30% of the measured sprite silhouette in coverage.mjs.
                    if(py < -22)head+=a
                    else if(py < 0)torso+=a
                    else if(py <= 16)legs+=a
                }
                expect(right-left).toBeGreaterThan(30)
                expect(legs).toBeGreaterThan(30)
                expect(torso).toBeGreaterThan(12)
                expect(head).toBeLessThan(legs*.5)
            }
        }
        expect(rgba.equals(repeat.rows[i].rgba)).toBe(true)
        if(i)expect(rgba.equals(atlas.rows[i-1].rgba)).toBe(false)
        let x=0,y=0,mass=0,peak=0
        for(let j=0;j<rgba.length/4;j++) {
            const a=rgba[j*4+3]
            x+=a*(j%w); y+=a*Math.floor(j/w); mass+=a; peak=Math.max(peak,a)
        }
        expect(peak).toBeLessThan(220)
        return {x:x/mass,y:y/mass,mass}
    })
    expect(samples.at(-1)!.y).toBeLessThan(samples[0].y-5)
    expect(Math.max(...samples.map(s=>s.x))-Math.min(...samples.map(s=>s.x))).toBeGreaterThan(1)
    expect(samples.at(-1)!.mass).toBeLessThan(samples[Math.floor(samples.length/2)].mass)
})

it.each([visual,poisonVisuals.gasFront])('matches the catalog, committed PNG/JSON and RGBA inventory for $id', visual => {
    const rig = effects.find(item => item.id === visual.id)!
    const committed = JSON.parse(readFileSync(`public/assets/particles/rig/${rig.id}.json`, 'utf8'))
    expect(committed.meta.id).toBe(rig.id)
    expect(committed.meta.logical).toEqual({ w: rig.width, h: rig.height })
    expect(committed.meta.anchor).toEqual(rig.anchor)
    expect(committed.meta.resolution).toBe(rig.resolution)
    expect(committed.animations.play).toHaveLength(rig.clip.count)
    expect(readFileSync(`public/assets/particles/rig/${rig.id}.png`).length).toBeGreaterThan(0)

    const { inventory, runtimeRgba } = JSON.parse(readFileSync('docs/evidence/gri-107/inventory.json', 'utf8'))
    const page = inventory[rig.id]
    expect(page).toBeDefined()
    expect(page.w).toBe(committed.meta.size.w)
    expect(page.h).toBe(committed.meta.size.h)
    expect(page.rgba).toBe(page.w * page.h * 4)
    expect(runtimeRgba).toBe(Object.values(inventory as Record<string, { w: number; h: number }>).reduce((sum, item) => sum + item.w * item.h * 4, 0))
})
