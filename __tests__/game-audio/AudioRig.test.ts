import { createHash } from "node:crypto"
import { readdirSync, readFileSync } from "node:fs"
import { basename } from "node:path"
import { it, expect, vi } from "vitest"
import { runtimePaths } from "../../vite/pwaInventory.mjs"
import { audioPaths, cues, sounds, Variations } from "../../src/game/systems/Audio/AudioCatalog"

it("distribui o piloto intacto e todas as famílias com duração, hash e URL versionada", () => {
    expect(cues.filter(k=>sounds[k].pack==="piloto-01")).toHaveLength(15)
    expect(cues.filter(k=>sounds[k].pack==="progressao-20")).toHaveLength(7)
    for (const pack of new Set(cues.map(k => sounds[k].pack))) {
        const files = cues.filter(k => sounds[k].pack === pack).flatMap(k => sounds[k].files.map(f => basename(f))).sort()
        const hashes = JSON.parse(readFileSync(`assets-src/audio/packages/${pack}/sources.json`, "utf8"))
        expect(Object.keys(hashes)).toHaveLength(files.length)
        expect(readdirSync(`public/assets/audio/${pack}`).sort()).toEqual(files)
    }
    const pilot = JSON.parse(readFileSync("assets-src/audio/packages/piloto-01/conferencia.json","utf8"))
    const progression = JSON.parse(readFileSync("assets-src/audio/packages/progressao-20/conferencia.json","utf8"))
    for (const [key, sample] of Object.entries(progression.samples)) expect(sample).toEqual(pilot.samples[key])
    const inventory = runtimePaths("teste")
    const unique = new Set<string>()
    for (const key of cues) {
        const s = sounds[key]
        const dir = `assets-src/audio/packages/${s.pack}/`
        const hashes = JSON.parse(readFileSync(dir + "sources.json", "utf8"))
        const refs = JSON.parse(readFileSync(dir + "conferencia.json", "utf8"))
        expect(s.files).toHaveLength(3)
        for (const file of s.files) {
            const slug = basename(file, ".mp3")
            const bytes = readFileSync("public/assets/" + file)
            const hash = createHash("sha256").update(bytes).digest("hex")
            expect(hash).toBe(hashes[slug].mp3)
            expect(refs.mp3[slug]).toMatchObject({ duration: s.duration, bytes: bytes.length })
            expect(inventory.has(`assets/${file}?v=teste`)).toBe(true)
            unique.add(hash)
        }
    }
    expect(unique.size).toBe(audioPaths.length)
    expect([...inventory].filter((p) => p.startsWith("assets/audio/"))).toHaveLength(audioPaths.length)
})

it("alterna todas as variantes por família sem consumir sorteios", () => {
    const rng = vi.spyOn(Math, "random")
    const v = new Variations()
    const results = cues.map((k) => Array.from({ length: 6 }, () => v.next(k)))
    const calls = rng.mock.calls.length
    rng.mockRestore()
    expect(calls).toBe(0)
    cues.forEach((k, i) => expect(results[i]).toEqual([...sounds[k].files, ...sounds[k].files]))
})
