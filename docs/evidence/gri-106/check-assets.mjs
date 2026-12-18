// Run from the project root with Node 24+: pnpm exec node docs/evidence/gri-106/check-assets.mjs
import assert from "node:assert/strict"
import { createHash } from "node:crypto"
import { existsSync, readFileSync } from "node:fs"
import { execFileSync } from "node:child_process"
import { CREATURE_RIG_CATALOG } from "../../../src/game/creature/visual/CreatureRigCatalog.ts"
import { RIG_ACTION_ORDER } from "../../../scripts/creature-rig/reference.ts"

const evidence = name => JSON.parse(readFileSync(new URL(name, import.meta.url)))
const { revision, removed, preserved, unchangedClips } = evidence("inventory.json")
const hash = bytes => [bytes.length, createHash("sha256").update(bytes).digest("hex")]
const original = path => execFileSync("git", ["show", `${revision}:public/assets/${path}`], { maxBuffer: 8 * 1024 * 1024 })
const retired = new Set(Object.values(removed).flatMap(Object.keys))
const paths = new Set()
for (const { name, texturePath, atlasPath, portraitPath } of CREATURE_RIG_CATALOG) {
    for (const path of [texturePath, atlasPath, portraitPath].filter(Boolean)) {
        assert(!paths.has(path), path)
        paths.add(path)
        const before = original(path)
        const after = readFileSync(`public/assets/${path}`)
        assert.deepEqual({ before: hash(before), after: hash(after) }, preserved[path], path)
        if (path !== atlasPath) {
            assert(before.equals(after), path)
            continue
        }
        const reference = JSON.parse(before)
        const atlas = JSON.parse(after)
        delete reference.meta.legacy
        assert.deepEqual(atlas, reference, path)
        assert.equal(atlas.meta.creature, name)
        for (const [i, action] of RIG_ACTION_ORDER.entries()) {
            for (const dir of ["up", "left", "down", "right"]) {
                const key = `${action}_${dir}`
                const clip = atlas.clips[key]
                assert.deepEqual([atlas.animations[key].length, clip.frameRate, clip.impactFrame ?? null], unchangedClips[name][i], `${name}/${key}`)
            }
        }
    }
}
assert.equal(paths.size, Object.keys(preserved).length)
for (const path of retired) assert(!existsSync(`public/assets/${path}`), path)
for (const file of ["network.json", "preview-network.json", "sheet-network.json"]) {
    const { assets, removedRequests } = evidence(file)
    assert.deepEqual(removedRequests, [], `${file}: requests to retired assets: ${JSON.stringify(removedRequests)}`)
    for (const path of assets) assert(!retired.has(path), path)
    for (const path of paths) if (!path.startsWith("portraits/")) assert(assets.includes(path), `${file}: ${path}`)
}
for (const [url, width, height, complete] of evidence("avatars.json")) {
    assert(paths.has(url.slice("/assets/".length)), url)
    assert.deepEqual([width, height, complete], [64, 64, true], url)
}
console.log(`${paths.size} artifacts checked against ${revision}; ${retired.size} retired paths absent from disk and browser responses.`)
