import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import sharp from 'sharp'

const dir = import.meta.dirname
for (const mode of ['canvas', 'webgl']) {
    const read = label => JSON.parse(readFileSync(`${dir}/${label}-${mode}.json`, 'utf8'))
    const before = read('before'), after = read('after')
    assert.deepEqual(after.events, before.events)
    for (let i=0; i<6; i++) assert.ok(after.events.some(e=>e[1]===i && e[2]==='gain'))
    assert.ok(after.events.some(e=>e[2]==='break'))
    assert.ok(after.events.some(e=>e[1]==='fx' && e[4]===.3))
    // The last activation is reset synchronously, before the next sample.
    assert.equal(after.events.filter(e=>e[1]==='fx').length,after.events.slice(0,-1).filter(e=>e[2]==='gain').length)
    assert.ok(after.samples.every(x=>x.lights===0 && x.peak>0))
    assert.equal(after.remaining, 0)
    assert.deepEqual(after.requests.sort(), ['json','png'].map(ext => `/assets/particles/rig/magic-shield.${ext}`))
}
const frames = []
for (let i = 0; i < 90; i++) {
    const frame = await sharp({create:{width:640,height:320,channels:3,background:'black'}})
        .composite(['before','after'].map((label,index) => ({input:`${process.argv[2]}/${label}-${i}.png`,left:index*320,top:0})))
        .removeAlpha().raw().toBuffer()
    frames.push(frame)
}
await sharp(Buffer.concat(frames), {raw:{width:640,height:320*frames.length,pageHeight:320,channels:3}})
    .webp({quality:94,loop:0,delay:33}).toFile(`${dir}/combat.webp`)
