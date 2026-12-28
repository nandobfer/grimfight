import { readFileSync } from "node:fs"
import { createHash } from "node:crypto"
import { it, expect } from "vitest"
import { music, musicPaths, tracks } from "../../src/game/systems/Audio/MusicCatalog"
import { runtimePaths } from "../../vite/pwaInventory.mjs"

it("covers complete public scores with contiguous, verified, versioned blocks", () => {
    expect(new Set(musicPaths).size).toBe(musicPaths.length)
    expect(tracks).toEqual(expect.arrayContaining(["grimfight","gathering","flight","king"]))
    const paths = runtimePaths("s21")
    for (const key of tracks) {
        const track = music[key]
        expect(track.license).toBe("LICENSE-MUSIC")
        expect(track.chunks.some(c => c.start === track.loop)).toBe(true)
        let frames = 0
        for (const block of track.chunks) {
            const data = readFileSync(`public/assets/${block.file}`)
            expect(paths.has(`assets/${block.file}?v=s21`)).toBe(true)
            expect(data.length).toBe(block.bytes)
            expect(createHash("sha256").update(data).digest("hex")).toBe(block.hash)
            expect(block.start).toBe(frames)
            frames += block.frames
        }
        expect(frames).toBe(track.frames)
    }
})
