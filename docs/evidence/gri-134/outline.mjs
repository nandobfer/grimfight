import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import Commands from 'phaser/src/gameobjects/graphics/Commands.js'
import render from 'phaser/src/gameobjects/graphics/GraphicsWebGLRenderer.js'
import Matrix from 'phaser/src/gameobjects/components/TransformMatrix.js'
// Historical comparison only: both contour implementations live in archived revisions.
const {drawGasOutline, gasUnionOutline} = await import(pathToFileURL(`${process.argv[3]}/src/game/fx/SauloPoisonGasGeometry.ts`))
const {GRAPHICS_PROFILES} = await import(pathToFileURL(`${process.argv[3]}/src/game/systems/Graphics/GraphicsQuality.ts`))

const previous = await import(pathToFileURL(`${process.argv[2]}/src/game/fx/SauloPoisonGasGeometry.ts`))
// WebGL trace, step 302: the three trails at peak occupancy, rounded to 0.01 px.
const trails = [
    [494,459.9,431.48,403.07,380.33,408.75,442.85,471.27,448.53,425.8,448.53,482.63,454.22,425.8],
    [453.84,479.51,453.84,428.18,454.58,477.31,454.58,431.84,454.58,477.31,454.58,426.16,454.58,482.99],
    [428.89,454.56,480.22,454.56,481.32,515.42,543.84,516.73,494,471.27,448.53,420.12,391.7],
].map(xs => xs.map(x => ({x, y:403})))

// Record only the Graphics commands used by these two revisions, outside the timed loop.
function record(circles, detail, before) {
    const buffer = []
    const g = {
        clear() { buffer.length = 0 },
        beginPath: () => buffer.push(Commands.BEGIN_PATH),
        lineStyle: (...args) => buffer.push(Commands.LINE_STYLE, ...args),
        arc: (...args) => buffer.push(Commands.ARC, ...args, 0),
        moveTo: (x,y) => buffer.push(Commands.MOVE_TO, x, y),
        lineTo: (x,y) => buffer.push(Commands.LINE_TO, x, y),
        strokePath: () => buffer.push(Commands.STROKE_PATH),
    }
    if (before) previous.drawGasOutline(g, circles, undefined, detail)
    else drawGasOutline(g, gasUnionOutline(circles), detail)
    return {commandBuffer: buffer, alpha:1, x:0, y:0, rotation:0, scaleX:1, scaleY:1, scrollFactorX:1, scrollFactorY:1}
}

// Stop at the WebGL pipeline boundary: no game update, batching, GPU or readback.
let segments = 0, paths = 0
const camera = {alpha:1, matrix:new Matrix(), scrollX:0, scrollY:0, addToRenderList() {}}
const pipeline = {strokeTint:{}, batchStrokePath(points) { paths++; segments += points.length - 1 }}
const renderer = {pipelines:{set: () => pipeline, preBatch() {}, postBatch() {}}}
function sample(objects, frames) {
    segments = paths = 0
    const start = performance.now()
    for (let n = 0; n < frames; n++) for (const obj of objects) render(renderer, obj, camera)
    return {ms:(performance.now()-start)/frames, segments:segments/frames, paths:paths/frames}
}

for (const preset of ['low','high']) {
    const detail = Math.max(0.35, GRAPHICS_PROFILES[preset].particles.quantityScale)
    const sets = [true,false].map(before => trails.map(t => record(t, detail, before)))
    const counts = sets.map(objects => sample(objects, 200))
    assert.equal(counts[0].paths, counts[1].paths)
    assert.ok(counts[1].segments > 0 && counts[1].segments < counts[0].segments)
    const times = [[],[]]
    for (let run=0; run<20; run++) {
        for (const i of [run%2, 1-run%2]) times[i].push(sample(sets[i], 200).ms)
    }
    console.log(preset, counts.map(({paths,segments}, i) => {
        const sorted = times[i].sort((a,b)=>a-b)
        return {paths, segments, medianMs:(sorted[9]+sorted[10])/2}
    }))
}
