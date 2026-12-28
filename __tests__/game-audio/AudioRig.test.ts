import { createHash } from "node:crypto"
import { readFileSync } from "node:fs"
import { basename } from "node:path"
import { it, expect, vi } from "vitest"
import { runtimePaths } from "../../vite/pwaInventory.mjs"
import { audioPaths, cues, sounds, Variations } from "../../src/game/systems/Audio/AudioCatalog"

it("distribui os 45 MP3 V1 distintos com duração, hash e URL versionada", () => {
    const dir = "assets-src/audio/packages/piloto-01/"
    const hashes = JSON.parse(readFileSync(dir + "sources.json", "utf8"))
    const refs = JSON.parse(readFileSync(dir + "conferencia.json", "utf8"))
    expect(cues).toHaveLength(15)
    const inventory = runtimePaths("teste")
    const unique = new Set<string>()
    for (const key of cues) {
        const s = sounds[key]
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
    expect(unique.size).toBe(45)
    expect(audioPaths.every(path => !path.startsWith("music/"))).toBe(true)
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
