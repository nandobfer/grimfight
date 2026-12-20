import { describe, expect, it, vi } from "vitest"
import { FakeScene } from "../support/fakePhaser"
import { EffectVisualRegistry } from '../../src/game/fx/visual/EffectVisualRegistry'
import { JsonAtlasEffectVisualDefinition } from '../../src/game/fx/visual/JsonAtlasEffectVisualDefinition'
import { HolyShield } from "../../src/game/objects/Projectile/HolyShield"
import { HolyShieldFx } from "../../src/game/fx/HolyShieldFx"
import type { Creature } from "../../src/game/creature/Creature"
import type { Game } from "../../src/game/scenes/Game"
vi.mock("phaser", async () => (await import("../support/fakePhaser")).fakePhaserModule)
import { readdirSync, readFileSync } from "node:fs"
import { join, relative } from "node:path"

const root = process.cwd()
const dirs = [join(root, "src/game/fx"), join(root, "src/game/objects/Projectile")]

function sourceFiles(dir: string): string[] {
    return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
        const path = join(dir, entry.name)
        if (entry.isDirectory()) return sourceFiles(path)
        return entry.name.endsWith(".ts") ? [path] : []
    })
}

/** Literal animation keys a file creates: `const animKey = "..."` and `key: "..."` inside anims.create. */
function literalAnimationKeys(source: string): string[] {
    const keys = new Set<string>()
    for (const match of source.matchAll(/const animKey = "([^"]+)"/g)) keys.add(match[1])
    for (const match of source.matchAll(/anims\.create\(\{\s*key: "([^"]+)"/g)) keys.add(match[1])
    return Array.from(keys)
}

describe("FX and projectile animation keys", () => {
    it("registered and literal animation keys have unique owners", () => {
        const owners = new Map<string, string[]>()
        const atlas = (key:string,path:string) => {
            const visual = EffectVisualRegistry.get(key)
            if (!(visual instanceof JsonAtlasEffectVisualDefinition)) throw Error(`Missing atlas ${key}`)
            const animation = `rig:${key}:${visual.purpose}`
            owners.set(animation, [...(owners.get(animation) ?? []),path])
        }
        EffectVisualRegistry.preload({textures:{exists:()=>false},load:{atlas}} as unknown as Phaser.Scene)

        for (const dir of dirs) {
            for (const file of sourceFiles(dir)) {
                for (const key of literalAnimationKeys(readFileSync(file, "utf8"))) {
                    owners.set(key, [...(owners.get(key) ?? []), relative(root, file)])
                }
            }
        }

        const collisions = Array.from(owners.entries()).filter(([, files]) => files.length > 1)
        expect(collisions).toEqual([])
        expect(owners.size).toBeGreaterThan(0)
    })

    it.each([true, false])("keeps shield sequences independent (flight first: %s)", (first) => {
        const scene = new FakeScene() as unknown as Game
        const owner = { getEnemyTeam: () => ({}) } as unknown as Creature
        const fire = () => new HolyShield(scene, 20, 20, owner).fireAtAngle(0, 20, 20)
        const announce = () => new HolyShieldFx(scene, 20, 20)
        const [shot, fx] = first ? [fire(), announce()] : [announce(), fire()].reverse()
        const flight = scene.anims.get("rig:holy_shield:flight")
        const aura = scene.anims.get("rig:fx-holy-shield-aura:announcement")
        expect(flight.repeat).toBe(-1)
        expect(aura.repeat).toBe(0)
        expect(flight.frames[0].textureFrame).toBe("holy-shield-0")
        expect(aura.frames[0].textureFrame).toBe("holy-shield-aura-0")
        fx.emit("animationcomplete")
        expect(fx.active).toBe(false)
        expect(shot.active).toBe(true)
        shot.destroy()
    })
})
