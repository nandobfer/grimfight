import { it, expect } from "vitest"
import { createHash } from "node:crypto"
import { readFileSync, readdirSync } from "node:fs"
import { basename } from "node:path"
import { runtimePaths } from "../../vite/pwaInventory.mjs"
import { sounds, audioPaths } from "../../src/game/systems/Audio/AudioCatalog"
import { navigationSounds } from "../../src/game/systems/Audio/NavigationSounds"

it("entrega A/B/C auditáveis e centrais para as dezesseis famílias", () => {
    const dir = "assets-src/audio/packages/navegacao-01/"
    const hashes = JSON.parse(readFileSync(dir+"sources.json","utf8"))
    const refs = JSON.parse(readFileSync(dir+"conferencia.json","utf8"))
    const inventory = runtimePaths("s19")
    expect(sounds).toMatchObject(navigationSounds)
    expect(Object.keys(navigationSounds)).toHaveLength(16)
    expect(new Set(audioPaths).size).toBe(audioPaths.length)
    const unique = new Set()
    for (const sound of Object.values(navigationSounds)) {
        expect(sound).toMatchObject({ spatial:false, channel:"interface", mode:"instant", pack:"navegacao-01" })
        expect(sound.files).toHaveLength(3)
        for (const file of sound.files) {
            const bytes = readFileSync(`public/assets/${file}`)
            const stem = basename(file, ".mp3")
            const metric = refs.mp3[stem]
            const hash = createHash("sha256").update(bytes).digest("hex")
            expect(hash).toBe(hashes[stem].mp3)
            expect(metric).toMatchObject({duration:sound.duration, bytes:bytes.length})
            expect(metric.edge).toBeLessThan(.01)
            expect(metric.dBTP).toBeLessThan(0)
            expect(refs.samples[metric.material]).toMatchObject({license:"CC0-1.0",sha256:expect.stringMatching(/^[a-f0-9]{64}$/)})
            expect(inventory.has(`assets/${file}?v=s19`)).toBe(true)
            unique.add(hash)
        }
    }
    expect(unique.size).toBe(48)
    expect(readdirSync("public/assets/audio/navegacao-01")).toHaveLength(unique.size)
})
