import { existsSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { Game } from "../../src/game/scenes/Game"
import { CreatureVisualRegistry } from "../../src/game/creature/visual/CreatureVisualRegistry"
import { RIG_ATLAS_MIGRATIONS, rigAtlasPaths, rigAtlasTextures } from "../../src/game/creature/visual/CreatureVisualMigration"
import { FakeAnimationManager } from "./fakeAnimationManager"
import { fxTextures } from "./fxTextures"
import { permissive } from "./phaserRuntimeStub"

/**
 * JSON cache double: serves the committed creature atlases (`<name>-atlas-data`) like the Preloader
 * would, from the URLs requested by the registered visual. Reject a missing atlas page as well.
 */
function committedAtlasCache() {
    const urls = new Map<string, string>()
    const publicFile = (url: string) => join(process.cwd(), "public/assets", url.split("?")[0])
    const loader = {
        atlas: (_key: string, image: string) => {
            if (!existsSync(publicFile(image))) throw new Error(`Missing atlas image ${image}`)
        },
        json: (key: string, url: string) => urls.set(key, url),
        spritesheet: () => undefined,
        svg: () => undefined,
    }
    CreatureVisualRegistry.preload(RIG_ATLAS_MIGRATIONS.map(({ name }) => name), { load: loader } as unknown as Phaser.Scene)
    return (key: unknown) => {
        const url = urls.get(String(key))
        return url ? JSON.parse(readFileSync(publicFile(url), "utf8")) : undefined
    }
}

/**
 * JSON cache double for scenes that do not go through the registry: a migrated texture's atlas (a
 * creature or one of its forms) from the path the game loads it from (`rigAtlasPaths`), any other
 * atlas from `characters/<name>.json`.
 */
export function committedAtlasJson(key: unknown): unknown {
    const match = /^(.+)-atlas-data$/.exec(String(key))
    if (!match) return undefined
    const texture = RIG_ATLAS_MIGRATIONS.flatMap(rigAtlasTextures).find(({ name }) => name === match[1])
    const atlasPath = texture ? rigAtlasPaths(texture).atlasPath : `spritesheets/characters/${match[1]}.json`
    const file = join(process.cwd(), "public/assets", atlasPath)
    return existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : undefined
}

/**
 * A Game scene for building real creatures under the Phaser runtime stub. Tests that use it
 * must install the stub first (vi.hoisted + vi.mock("phaser"), as in DranhoCombatFlow).
 * Creatures start off the board, like a unit that was just bought or summoned.
 */
export function createCreatureScene(overrides: Record<string, unknown> = {}) {
    const anims = new FakeAnimationManager()
    const scene = permissive(Object.create(Game.prototype) as Game & Record<string, unknown>)
    Object.assign(scene, {
        anims,
        textures: permissive(fxTextures),
        cache: permissive({ json: permissive({ get: committedAtlasCache() }) }),
        state: "idle",
        grid: permissive({ worldToCell: () => null, getBandForRow: () => null, updateCharacterCount() {} }),
        ...overrides,
    })
    return { scene: scene as Game, anims }
}

/** In-memory localStorage for store/bench persistence. */
export function installMemoryStorage() {
    const data = new Map<string, string>()
    const storage = {
        getItem: (key: string) => data.get(key) ?? null,
        setItem: (key: string, value: string) => void data.set(key, value),
        removeItem: (key: string) => void data.delete(key),
        clear: () => data.clear(),
    }
    ;(globalThis as Record<string, unknown>).localStorage = storage
    return data
}
