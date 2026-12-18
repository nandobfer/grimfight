import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import sharp from 'sharp'

const dir = import.meta.dirname
for (const mode of ['canvas', 'webgl']) {
    const read = label => JSON.parse(readFileSync(`${dir}/${label}-${mode}.json`, 'utf8'))
    const before = read('before'), after = read('after')
    assert.deepEqual(after.events, before.events)
    for (const source of ['Deadly Poison', 'Life Drain', 'Veneno Catalisador']) {
        assert.ok(after.events.some(event => event[5] === source))
    }
    assert.equal(after.remaining, 0)
    assert.deepEqual(after.requests.filter(path => !path.endsWith('/poison_magic.png')).sort(),
        ['attack', 'hit'].flatMap(name => ['json','png'].map(ext => `/assets/particles/rig/poison-${name}.${ext}`)))
}
const frames = []
for (let i = 0; i < 162; i++) {
    const frame = await sharp({create:{width:392,height:160,channels:3,background:'black'}})
        .composite(['before','after'].map((label,index) => ({input:`${process.argv[2]}/${label}-${i}.png`,left:index*196,top:0})))
        .removeAlpha().raw().toBuffer()
    frames.push(frame)
}
await sharp(Buffer.concat(frames), {raw:{width:392,height:160*frames.length,pageHeight:160,channels:3}})
    .webp({quality:94,loop:0,delay:33}).toFile(`${dir}/combat.webp`)
