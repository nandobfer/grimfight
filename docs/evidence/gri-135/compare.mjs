import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import sharp from 'sharp'

const [, , dir, output] = process.argv
assert.ok(dir && output, 'Uso: compare.mjs <pasta-das-capturas> <saída.webp>')
for (const mode of ['canvas', 'webgl']) {
    const read = label => JSON.parse(readFileSync(`${dir}/${label}-${mode}.json`, 'utf8'))
    const before = read('before'), after = read('after')
    assert.deepEqual(after.events, before.events)
    assert.deepEqual(after.path, before.path)
    if (mode === 'webgl') {
        for (const label of ['repeat','unlit']) {
            const sample = read(label)
            assert.deepEqual(sample.events, before.events)
            assert.deepEqual(sample.path, before.path)
            assert.equal(sample.remaining, 0)
            if (label === 'unlit') assert.ok(sample.samples.every(row => row.capacity === 0))
        }
    }
    for (const source of ['Acid Flask', 'Alchemical Detonation']) {
        assert.ok(after.events.some(event => event[5] === source))
    }
    assert.equal(after.remaining, 0)
    assert.deepEqual(after.requests.sort(), ['burst-large','burst-small','flask-large','flask-small','gas-cloud']
        .flatMap(name => ['json','png'].map(ext => `/assets/particles/rig/maricuri-${name}.${ext}`)))
    console.log(mode, after.events.length, after.path.length)
}
const frames = []
for (let i = 0; i < 125; i++) {
    const frame = await sharp({create:{width:1024,height:384,channels:3,background:'black'}})
        .composite(['before','after'].map((label,index) => ({input:`${dir}/${label}-${i}.png`,left:index*512,top:0})))
        .removeAlpha().raw().toBuffer()
    frames.push(frame)
}
await sharp(Buffer.concat(frames), {raw:{width:1024,height:384*frames.length,pageHeight:384,channels:3}})
    .webp({quality:90,loop:0,delay:50}).toFile(output)
