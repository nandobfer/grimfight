import sharp from 'sharp'
import { readFileSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'

const root = process.argv[2]
const out = name => fileURLToPath(new URL(name, import.meta.url))
for (const mode of ['canvas', 'webgl']) {
    const runs = ['before','after'].map(label => JSON.parse(readFileSync(`${root}/${label}-${mode}.json`)))
    const [before, after] = runs
    for (const key of ['events','flight','contacts','poisons']) {
        assert.equal(before[key].length, after[key].length, `${mode}: ${key}`)
        before[key].forEach((row,i)=>assert.deepEqual(row,after[key][i],`${mode}: ${key} ${i}`))
    }
    assert.equal(after.requests.length, 8)
    assert.equal(new Set(after.requests).size, 8)
    const { events, flight, requests } = after
    console.log(mode, events.length, flight.length, events.filter(e=>e[2]==='Serpent Volley').length)
    writeFileSync(out(`${mode}.json`), JSON.stringify({ events, flight, requests, peak: after.peak, contacts: after.contacts, poisons: after.poisons }))
    const frames = []
    for (let i=0; i<60; i++) {
        const inputs = ['before','after'].map((label,j)=>({input:`${root}/${label}-${mode}-${i}.png`,left:j*480,top:0}))
        frames.push(await sharp({create:{width:960,height:360,channels:4,background:'black'}}).composite(inputs).raw().toBuffer())
    }
    async function encode(name, start, end, delay) {
        await sharp(Buffer.concat(frames.slice(start,end)), {raw:{width:960,height:360*(end-start),channels:4,pageHeight:360}})
            .webp({quality:87,loop:0,delay}).toFile(out(`${name}.webp`))
    }
    await encode(mode,0,60,50)
    if (mode==='canvas') await encode('impact',26,36,180)
}
