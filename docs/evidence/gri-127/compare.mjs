import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import sharp from 'sharp'

const output = name => new URL(name, import.meta.url)
const measurements = {}
const review = process.argv.includes('--exit')
const revision = review || process.argv.includes('--revision')
const prefix = revision ? 'v2-' : ''
function verifyFlights(before, after, hits) {
    const tolerance = 1e-6
    assert.equal(after.length, hits.length + 1) // plus Megumin
    assert.equal(before.length, after.length)
    for (const [i, flight] of after.entries()) {
        const ref = before[i], {first,contact,caster} = flight
        assert.equal(flight.launch,ref.launch)
        assert.equal(caster,ref.caster)
        for(const key of ['x','y','width','height']) assert.ok(Math.abs(first[key]-ref.first[key])<tolerance)
        for(const key of ['velocity','origin','pos','center']) {
            first[key].forEach((v,j)=>assert.ok(Math.abs(v-ref.first[key][j])<tolerance))
        }
        assert.equal(first.step,ref.first.step)
        first.renderedCenter.forEach((v,j)=>assert.ok(Math.abs(v-first.pos[j])<tolerance))
        assert.equal(first.scale,caster===2 ? 1 : 0.65)
        assert.equal(ref.first.scale,1)
        assert.ok(first.visible && contact.visible)
        assert.equal(contact.step,ref.contact.step)
        assert.equal(contact.victim,ref.contact.victim)
        assert.deepEqual(contact.point,ref.contact.point)
    }
}
for (const renderer of ['canvas', 'webgl']) {
    const load = label => JSON.parse(readFileSync(`${process.argv[2]}/${label}-${renderer}.json`))
    const [{frames:left, resources:before, flights:original, impacts:previous, ...reference}, {frames:right,resources:after,flights,impacts,transition,numbers,...current}] =
        (revision ? ['v1', review ? 'exit-after' : 'v2'] : ['before','after']).map(load)
    if(review && renderer==='canvas') {
        const prior=load('exit-before')
        assert.deepEqual(prior.hits,current.hits)
        assert.deepEqual(prior.shots,current.shots)
        assert.equal(current.shots[2].launch[0],67)
        const tiles=[]
        for(const [row,strip] of [prior.transition,transition].entries()) {
            for(const [column,frame] of strip.entries()) {
                const input=await sharp(Buffer.from(frame,'base64')).extract({left:280,top:260,width:108,height:128}).png().toBuffer()
                tiles.push({input,left:108*column,top:128*row})
            }
        }
        await sharp({create:{width:108*transition.length,height:256,channels:3,background:'black'}})
            .composite(tiles).png().toFile(output('exit-canvas.png').pathname)
    }
    if(revision){
        verifyFlights(original,flights,current.hits)
        assert.equal(previous.length,impacts.length)
        for(const [step,victim,,,type] of current.hits){
            const matches = e=>e.step===step && e.victim===victim
            assert.equal(previous.find(matches).type,type)
            const {point:[x,y]}=flights.find(f=>matches(f.contact)).contact
            assert.deepEqual(impacts.filter(matches),[{step,victim,type:'fire',frame:'firehit-0',x,y}])
        }
    }
    assert.deepEqual(current,reference)
    assert.equal(left.length,right.length)
    measurements[renderer] = {...current,before,after,original,flights,previous,impacts,numbers}
    const width=920, height=400, frames=[]
    for (const [i,frame] of left.entries()) {
        const pair = sharp({create:{width,height,channels:3,background:'black'}})
            .composite([frame,right[i]].map((value,j)=>({input:Buffer.from(value,'base64'),left:j*width/2,top:0})))
        frames.push(await pair.removeAlpha().raw().toBuffer())
    }
    await sharp(Buffer.concat(frames),{raw:{width,height:height*frames.length,pageHeight:height,channels:3}})
        .webp({quality:90,effort:2,delay:33,loop:0}).toFile(output(`${prefix}${renderer}.webp`).pathname)
}
writeFileSync(output(prefix+'measurements.json'),JSON.stringify(measurements,null,2)+'\n')
