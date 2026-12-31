import { it, expect, vi } from "vitest"
const runtime = await vi.hoisted(async () => {
    const { createPhaserRuntimeStub } = await import("../support/phaserRuntimeStub")
    return Object.assign(globalThis, { Phaser: createPhaserRuntimeStub() }).Phaser
})
vi.mock(
    "phaser",
    () =>
        new Proxy(
            { __esModule: true },
            {
                get: (o, k) => (k === "default" ? runtime : k in o ? Reflect.get(o, k) : Reflect.get(runtime, k)),
                has: () => true,
            },
        ),
)
import { CharacterRegistry } from "../../src/game/creature/CharacterRegistry"
import {poisonCoverage,poisonSounds} from "../../src/game/systems/Audio/PoisonAudioCatalog"
import refs from "../../assets-src/audio/packages/veneno-alquimia-07/conferencia.json"
import hashes from "../../assets-src/audio/packages/veneno-alquimia-07/sources.json"
import bolor from "../../assets-src/audio/packages/bolor-263/conferencia.json"

it("cobre os sete registros com uma assinatura principal por herói",()=>{
    expect(Object.keys(poisonCoverage)).toHaveLength(7)
    for(const name of Object.keys(poisonCoverage)){
        expect(CharacterRegistry.has(name)).toBe(true)
        expect(Object.values(poisonSounds).filter(s=>s.owner===name&&s.role==="cast")).toHaveLength(1)
    }
    for(const sample of Object.values(refs.samples)){
        expect(sample.license).toBe("CC0-1.0")
        expect(sample.author).toBeTruthy()
        expect(sample.sha256).toMatch(/^[a-f0-9]{64}$/)
    }
    expect(new Set(Object.values(hashes).map(h=>h.wav)).size).toBe(66)
    for(const [key,sound] of Object.entries(poisonSounds)) for(const variant of "abc"){
        const metrics={...refs.mp3,...bolor.mp3}
        const m=metrics[`${key}-${variant}` as keyof typeof metrics]
        expect(m.dBTP).toBeLessThan(-.95)
        expect(m.onset).toBeLessThanOrEqual(.03)
        expect(m.tail).toBeLessThanOrEqual(.3)
        if(sound.mode==="persistent") expect(m).toMatchObject({loopStart:.1,loopEnd:sound.duration-.1,seam:expect.any(Number)})
    }
})
