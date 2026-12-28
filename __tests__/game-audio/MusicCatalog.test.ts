import { readFileSync } from "node:fs"
import { createHash } from "node:crypto"
import { it, expect } from "vitest"
import { music, musicPaths, tracks, towerTitles,towerAvailable } from "../../src/game/systems/Audio/MusicCatalog"
import { runtimePaths } from "../../vite/pwaInventory.mjs"
import { join } from "node:path"
import type { TowerTrack } from "../../src/game/systems/Audio/MusicCatalog"

it("separa as gravações privadas e verifica os blocos das duas gerações disponíveis",()=>{
    const seen=new Set<string>()
    for (const key of Object.keys(towerTitles) as TowerTrack[]) {
        const score=music[key]
        let frames=0
        for (const block of score.chunks) {
            expect(block.start).toBe(frames)
            expect(seen.has(block.file)).toBe(false)
            seen.add(block.file)
            expect(musicPaths.includes(block.file)).toBe(score.distributable)
            for (const folder of [process.env.MUSIC_PRIVATE_S22,process.env.MUSIC_REPLAY_S22]) {
                if (!folder) continue
                const bytes=readFileSync(join(folder,block.file))
                expect(bytes.length).toBe(block.bytes)
                expect(createHash("sha256").update(bytes).digest("hex")).toBe(block.hash)
            }
            frames+=block.frames
        }
        expect(frames).toBe(score.frames)
    }
})

it("covers complete public scores with contiguous, verified, versioned blocks", () => {
    expect(new Set(musicPaths).size).toBe(musicPaths.length)
    expect(tracks).toEqual(expect.arrayContaining(["grimfight","gathering","flight","king"]))
    expect(music.grimfight.chunks.length+music.gathering.chunks.length).toBe(39)
    expect([music.grimfight.title,music.gathering.title]).toEqual(["Grimfight","The Gathering"])
    expect(createHash("sha256").update(readFileSync("src/game/systems/Audio/MusicBlocks.json")).digest("hex"))
        .toBe("890c026e43937fdf3cbff36f1cbc032ee9ee68146c6b0f785087677ea7755df1")
    for(const key of Object.keys(towerTitles)) expect(tracks.includes(key as typeof tracks[number])).toBe(towerAvailable)
    const paths = runtimePaths("s21")
    for (const key of tracks) {
        const track = music[key]
        expect(track.distributable).toBe(true)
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
