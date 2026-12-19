import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import sharp from 'sharp'

const output = name => new URL(name, import.meta.url)
const measurements = {}
for (const renderer of ['canvas', 'webgl']) {
    const [{frames:left, resources:before, ...reference}, {frames:right,resources:after,...current}] =
        ['before','after'].map(label => JSON.parse(readFileSync(`${process.argv[2]}/${label}-${renderer}.json`)))
    assert.deepEqual(current,reference)
    assert.equal(left.length,right.length)
    measurements[renderer] = {...current,before,after}
    const width=920, height=400, frames=[]
    for (const [i,frame] of left.entries()) {
        const pair = sharp({create:{width,height,channels:3,background:'black'}})
            .composite([frame,right[i]].map((value,j)=>({input:Buffer.from(value,'base64'),left:j*width/2,top:0})))
        frames.push(await pair.removeAlpha().raw().toBuffer())
    }
    await sharp(Buffer.concat(frames),{raw:{width,height:height*frames.length,pageHeight:height,channels:3}})
        .webp({quality:90,effort:2,delay:33,loop:0}).toFile(output(`${renderer}.webp`).pathname)
}
writeFileSync(output('measurements.json'),JSON.stringify(measurements,null,2)+'\n')
