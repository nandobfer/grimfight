import { expect, it, vi } from "vitest"
import { Preloader } from "../../src/game/scenes/Preloader"
import { CREATURE_RIG_CATALOG } from "../../src/game/creature/visual/CreatureRigCatalog"
import { bossVisuals, iceVisuals, woodlandVisuals } from "../../src/game/fx/visual/EffectVisualRegistry"
import { BOSS_SPECIES } from "../../src/game/systems/MonsterAttacks/MonsterAttackPatterns"

vi.mock("phaser", async () => (await import("../support/fakePhaser")).fakePhaserModule)

const species = ["ice_elemental", "forest_wolf", "forest_spider", "skeleton_king", "glacial_guardian", "ancient_ent"]

/** Runs the real Preloader (real registries) against a loader that records every request. */
function requests(destination?: string) {
    const calls: { method: string; key: unknown; urls: string[] }[] = []
    const load = new Proxy({} as Record<string, unknown>, {
        get: (_, method: string) => (...args: unknown[]) => {
            calls.push({ method, key: args[0], urls: args.filter((a): a is string => typeof a === "string") })
            return load
        },
    })
    const scene = destination ? new Preloader(destination) : new Preloader()
    Object.assign(scene, { load, textures: { exists: () => false } })
    scene.preload()
    return calls
}

it("the Tower entry requests the rigs of the six dungeon species and the atlases their abilities reuse", () => {
    const calls = requests()
    const urls = calls.flatMap((c) => c.urls).map((url) => url.split("?")[0])
    const keys = new Set(calls.map((c) => c.key))
    for (const name of species) {
        const rig = CREATURE_RIG_CATALOG.find((entry) => entry.name === name)!
        expect(rig, name).toBeDefined()
        expect(urls, name).toContain(rig.texturePath)
        expect(urls, name).toContain(rig.atlasPath)
    }
    for (const { theme } of Object.values(BOSS_SPECIES)) expect(keys).toContain(bossVisuals[theme].textureKey)
    expect(keys).toContain(iceVisuals.icespike.textureKey)
    expect(keys).toContain(woodlandVisuals.web.textureKey)
    expect(keys).toContain(woodlandVisuals.root.textureKey)
})
