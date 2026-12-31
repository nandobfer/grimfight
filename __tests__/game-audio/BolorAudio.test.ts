import { expect, it } from "vitest"
import { setup } from "../support/bolor"
import { profile } from "../../src/game/systems/Audio/CombatAudioProfiles"
import { poisonSounds } from "../../src/game/systems/Audio/PoisonAudioCatalog"
import { createHash } from "node:crypto"
import { readFileSync } from "node:fs"
import sources from "../../assets-src/audio/packages/bolor-263/sources.json"

it("marreta de madeira, implantação com vítima e uma eclosão coletiva; cura só se efetiva", () => {
    const { a, z, s, emit } = setup()
    expect(profile(a)).toMatchObject({ weapon: "hammer", surface: "wood", flight: false })
    a.landAttack()
    a.target = s
    a.landAttack()
    const contacts = emit.mock.calls.filter((c) => c[0] === "sporePlant")
    expect(contacts.map((c) => c[4])).toEqual([z, s])
    expect(contacts.every((c) => c[2] === a)).toBe(true)
    a.gainMana(a.maxMana)
    expect(emit.mock.calls.filter((c) => c[0] === "sporeHarvest")).toHaveLength(1)
    expect(emit.mock.calls.filter((c) => c[0] === "sporeHeal")).toHaveLength(0)
})
it("confere A/B/C contra os hashes do Audio Rig", () => {
    const hashes = new Set()
    for (const sound of Object.values(poisonSounds).filter((s) => s.owner === "bolor")) {
        expect(sound.mode).toBe("instant")
        expect(sound.files).toHaveLength(3)
        for (const file of sound.files) {
            const stem = file.split("/").pop()!.slice(0, -4) as keyof typeof sources
            const hash = createHash("sha256")
                .update(readFileSync("public/assets/" + file))
                .digest("hex")
            expect(hash).toBe(sources[stem].mp3)
            hashes.add(hash)
        }
    }
    expect(hashes.size).toBe(Object.keys(sources).length)
})
