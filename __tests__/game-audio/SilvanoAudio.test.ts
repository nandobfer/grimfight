import { expect, it } from "vitest"
import { audioPaths, wildSounds } from "../../src/game/systems/Audio/AudioCatalog"
import { profile } from "../../src/game/systems/Audio/CombatAudioProfiles"

it("publica as vozes da alcateia e os contatos de combate sem compartilhar variantes", () => {
    const paths = new Set<string>()
    for (const sound of Object.values(wildSounds)) {
        expect(sound.channel).toBe("combat")
        expect(sound.files.length).toBeGreaterThanOrEqual(3)
        for (const file of sound.files) {
            expect(paths.has(file)).toBe(false)
            paths.add(file)
            expect(audioPaths).toContain(file)
        }
    }
    expect(profile({ name: "silvano" })).toMatchObject({ weapon: "staff", flight: true })
    expect(profile({ name: "pastor_bear" }).weapon).toBe("claw")
    expect(profile({ name: "pastor_wolf" }).weapon).toBe("bite")
    expect(profile({ name: "pastor_raven" }).weapon).toBeUndefined()
})
