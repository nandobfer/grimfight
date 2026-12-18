// Run after the browser probe, before regenerating the shared inventory.
import { readFileSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
import { rigAtlasPaths } from '../../../src/game/creature/visual/CreatureVisualMigration.ts'

const name = 'skeleton_assassin'
const file = new URL('../gri-36/load-times.json', import.meta.url)
const table = JSON.parse(readFileSync(file, 'utf8'))
const data = JSON.parse(readFileSync(new URL('skeleton-assassin-check.json', import.meta.url), 'utf8'))
assert.deepEqual(data.errors, [])
assert.ok(data.battle.atlas.combat.frames.length && data.battle.legacy.summons.length)
const { texturePath, atlasPath } = rigAtlasPaths({ name, kind:'monster', legacy:'lpc' })
const median = visual => {
    const row = data.load.find(r => r.creature === name && r.visual === visual)
    assert.equal(row.samples.length, 7)
    assert.equal(row.medianMs, [...row.samples].sort((a,b)=>a-b)[3])
    for (const [path,hash] of Object.entries(row.files)) {
        assert.equal(createHash('sha256').update(readFileSync('public/assets/'+path)).digest('hex'),hash)
    }
    return row.medianMs
}
const hashes = data.load.find(r => r.visual === 'atlas').files
table.creatures[name] = {
    legacyMedianMs: median('legacy'), atlasMedianMs: median('atlas'), runs:7,
    evidence:'docs/evidence/gri-41/skeleton-assassin-check.json#load', measuredAt:data.measuredAt,
    atlasSha256:{ png:hashes[texturePath], json:hashes[atlasPath] },
}
writeFileSync(file, JSON.stringify(table,null,2)+'\n')
