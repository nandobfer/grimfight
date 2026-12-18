import sharp from "sharp"
import assert from "node:assert/strict"
import { readFileSync, writeFileSync } from "node:fs"

const dir = process.argv[2]
const out = "docs/evidence/gri-113/v2"
const save = (key, data) => writeFileSync(`${out}/${key}.json`, JSON.stringify(data, null, 2) + "\n")
const metrics = {}
const captures = {}
const audit = {}
const statikk = events => events.filter(([, source]) => source === "Guinsoo's Rage")
const rodolfo = events => events.filter(([, source]) => source === "Chain Lightning")
const withoutHp = events => events.map(event => event.slice(0, 4))
for (const renderer of ["canvas", "webgl"]) {
    const base = JSON.parse(readFileSync(`${dir}/${renderer}-base.json`))
    const final = JSON.parse(readFileSync(`${dir}/${renderer}-final.json`))
    audit[renderer] = {}
    for (const mode of ["isolated", "statikk", "combat", "unlit"]) {
        const original = base[mode].events
        const actual = final[mode].events
        const route = rodolfo(base[mode === "isolated" ? "soloRod" : "rodolfo"].events)
        const oldHits = statikk(original)
        assert.equal(oldHits.length, mode === "isolated" ? 1 : 5)
        assert.equal(route.length, oldHits.length)
        // D1/D2: only timing and route change. Use the original Rodolfo's frozen
        // route and the original Statikk's raw and effective damage at each index.
        const expected = oldHits.map(([, source, , raw, lost], i) => {
            assert.ok(lost > 0)
            return [0, source, route[i][2], raw, lost]
        })
        assert.deepEqual(actual, [...expected, ...rodolfo(original)], `${renderer} ${mode}`)
        audit[renderer][mode] = { base: original, final: actual }
    }
}
for (const stage of ["before", "after"]) {
    const result = {}
    for (const renderer of ["canvas", "webgl"]) {
        const key = `${renderer}-${stage}`
        const runs = JSON.parse(readFileSync(`${dir}/${key}.json`))
        metrics[key] = {}
        for (const [mode, run] of Object.entries(runs)) {
            const { elapsed, lights, peak, remaining } = run
            metrics[key][mode] = { elapsed, lights, peak, remaining }
            delete run.elapsed
            assert.equal(remaining, 0, `${key} ${mode}`)
            if (stage === "before") continue
            const previous = captures.before[renderer][mode]
            assert.deepEqual(rodolfo(run.events), rodolfo(previous.events))
            const measured = audit[renderer][mode]
            if (measured) {
                assert.deepEqual(previous.events, withoutHp(measured.base))
                assert.deepEqual(run.events, withoutHp(measured.final))
            } else assert.deepEqual(run.events, previous.events)
            assert.equal(run.shots, 0)
            assert.equal(run.instant, run.events.length)
            assert.equal(peak, run.instant)
            assert.equal(run.nodes, run.instant + (["combat", "unlit"].includes(mode) ? 2 : 1))
            if (rodolfo(run.events).length && run.instant <= 5) {
                assert.deepEqual(run.lines, previous.lines)
                assert.deepEqual(run.widths, previous.widths.slice(0, 3))
                assert.equal(run.end, previous.end)
            }
        }
        if (stage === "after") {
            assert.deepEqual(runs.rodolfo.lines, runs.statikk.lines)
            assert.deepEqual(runs.rodolfo.widths, runs.statikk.widths)
            assert.equal(runs.statikk.instant, 5)
            assert.equal(runs.isolated.instant, 1)
            assert.equal(runs.combat.instant, 10)
            for (const key of ["end", "hitEnd"]) {
                assert.ok(Math.abs(runs.fast[key] * 2 - runs.rodolfo[key]) <= 2)
                assert.ok(runs.fast[key] < runs.switch[key] && runs.switch[key] < runs.rodolfo[key])
            }
            assert.ok(runs.switch.end < runs.fade.end && runs.fade.end < runs.rodolfo.end)
        }
        result[renderer] = runs
    }
    captures[stage] = result
    if (!process.argv.includes("--check-only")) save(`combat-${stage}`, result)
}
save("damage-audit", audit)
if (process.argv.includes("--check-only")) process.exit(0)
save("performance", metrics)

async function compare(name, left, right, count = 30) {
    const frames = []
    for (let i = 0; i < count; i++) {
        const pair = [left, right].map((prefix, j) => ({input: `${dir}/${prefix}-${i}.png`, left: j * 420, top: 0}))
        frames.push(await sharp({create:{width:840,height:420,channels:4,background:"black"}}).composite(pair).raw().toBuffer())
    }
    await sharp(Buffer.concat(frames), {raw:{width:840,height:420*count,pageHeight:420,channels:4}})
        .webp({quality:86,delay:count===3?350:33,loop:0}).toFile(`${out}/${name}.webp`)
}
for (const mode of ["rodolfo", "statikk", "isolated", "combat", "unlit"]) {
    await compare(["rodolfo", "statikk"].includes(mode) ? `${mode}-before-after` : mode, `canvas-before-${mode}`, `canvas-after-${mode}`)
}
await compare("statikk-vs-rodolfo", "canvas-after-statikk", "canvas-after-rodolfo")
await compare("chain", "canvas-after-compact", "canvas-after-rodolfo")
await compare("webgl", "webgl-after-statikk", "webgl-after-rodolfo", 3)
