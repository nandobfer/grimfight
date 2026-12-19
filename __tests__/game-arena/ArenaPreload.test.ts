import { afterEach, expect, it, vi } from "vitest"
import { Preloader } from "../../src/game/scenes/Preloader"
import { themes } from "../../src/game/systems/Arena/ArenaThemeRegistry"

vi.mock("phaser", async () => (await import("../support/fakePhaser")).fakePhaserModule)
vi.mock("../../src/game/creature/CharacterRegistry", () => ({ CharacterRegistry: { preloadVisuals() {} } }))
vi.mock("../../src/game/creature/monsters/MonsterRegistry", () => ({ MonsterRegistry: { preloadVisuals() {} } }))
vi.mock("../../src/game/systems/Items/ItemRegistry", () => ({ ItemRegistry: { entries: () => [] } }))
vi.mock("../../src/game/objects/Projectile/DarkCleave", () => ({ DarkCleave: { preload() {} } }))

afterEach(() => vi.unstubAllGlobals())

it("requests one matching PNG/JSON pair per arena and refreshes both URLs on deploy", () => {
    const ids = themes.map(({ id }) => id)
    expect(ids).toContain("necropolis")
    expect(new Set(ids).size).toBe(ids.length)
    for (const version of ["build-a", "build-b"]) {
        vi.stubGlobal("__ASSET_VERSION__", version)
        const scene = new Preloader()
        const load = { setPath: vi.fn(), atlas: vi.fn(), image: vi.fn(), svg: vi.fn(), spritesheet: vi.fn() }
        Object.assign(scene, { load, textures: { exists: (key: string) => key === "parry" } })
        scene.preload()
        expect(load.setPath).toHaveBeenCalledWith("assets")
        const arenas = load.atlas.mock.calls.filter(([key, png]) => themes.some(t => t.id === key) || png.startsWith("arenas/"))
        expect(arenas).toEqual(themes.map(({ id }) => [id, `arenas/${id}.png?v=${version}`, `arenas/${id}.json?v=${version}`]))
    }
})
