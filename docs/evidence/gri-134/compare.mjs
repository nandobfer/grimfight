import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { copyFile, readFile, writeFile } from 'node:fs/promises'
import sharp from 'sharp'

const dir = process.argv[2] ?? '/tmp/opencode/gri134-v3'
const output = name => process.argv[4] ? `${process.argv[4]}/${name}` : fileURLToPath(new URL(`v3/${name}`, import.meta.url))
const summary = {}
for (const mode of process.argv[3] ? [process.argv[3]] : ['canvas', 'webgl']) {
    const traces = await Promise.all(['before','after'].map(async label =>
        JSON.parse(await readFile(`${dir}/${label}-${mode}.json`, 'utf8'))))
    const [before,after] = traces
    for (const key of ['events','route','emissions']) {
        assert.equal(after[key].length,before[key].length)
        after[key].forEach((row,i)=>assert.deepEqual(row,before[key][i], `${mode} ${key} ${i}: ${row} vs ${before[key][i]}`))
    }
    const gas = after.events.filter(row => row[3] === 'Poison Gas')
    assert.ok(gas.length)
    if(mode === 'canvas' && after.peakCost?.upper){
        // Sample the first four pixels inside the upper envelope without the diagnostic strokes.
        const {upper} = after.peakCost
        const [hidden,both] = await Promise.all(['hidden','both'].map(name =>
            sharp(`${dir}/${name}.png`).removeAlpha().raw().toBuffer({resolveWithObject:true})))
        let visible = 0
        for(const [x,y] of upper){
            let green = 0
            for(let j=0;j<4;j++){
                const i = ((y+j)*both.info.width+x)*3+1
                green += both.data[i]-hidden.data[i]
            }
            if(green/4 >= 10)visible++
        }
        // The rear plane may be occluded by units and HUD. Require broad coverage despite that.
        assert.ok(visible >= upper.length * .7 && visible > 0, `upper vapor ${visible}/${upper.length}`)
        after.peakCost.upperCoverage = { visible, columns: upper.length }
        delete after.peakCost.upper
    }
    const stats = ({peak,peakObjects,requests,metrics,resources,peakCost}) => ({peak,peakObjects,requests,metrics,resources,peakCost})
    summary[mode] = { frames: after.route.length, emissions: after.emissions.length, hits: after.events.length,
        gasHits: gas.length, gasDamage: gas.reduce((sum,row)=>sum+row[5],0), before: stats(before), after: stats(after) }
    const frames = []
    for (let i=0; i<after.route.length/6; i++) {
        const inputs = ['before','after'].map((label,j)=>({input:`${dir}/${label}-${mode}-${i}.png`,left:560*j,top:0}))
        if(i===30) {
            await copyFile(inputs[1].input,output(`radius-${mode}.png`))
            continue
        }
        frames.push(await sharp({create:{width:1120,height:300,channels:3,background:'black'}})
            .composite(inputs).removeAlpha().raw().toBuffer())
    }
    const raw = {width:1120,height:300*frames.length,channels:frames[0].length/(1120*300),pageHeight:300}
    await sharp(Buffer.concat(frames),{raw}).webp({quality:82,loop:0,delay:frames.map((_,i)=>i===29?200:100)})
        .toFile(output(`${mode}.webp`))
}
for (const [mode,data] of Object.entries(summary)) await writeFile(output(`${mode}.json`), JSON.stringify(data,null,2)+'\n')
