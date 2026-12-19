import { expect, it, vi } from "vitest"
const runtime = await vi.hoisted(async () => {
    const { createPhaserRuntimeStub } = await import("../support/phaserRuntimeStub")
    const stub = createPhaserRuntimeStub()
    Object.assign(globalThis, { Phaser: stub })
    return stub
})
vi.mock(
    "phaser",
    () =>
        new Proxy(
            { __esModule: true },
            {
                get: (target, key) => (key === "default" ? runtime : key in target ? Reflect.get(target, key) : runtime[key]),
                has: () => true,
            },
        ),
)
import { Game } from "../../src/game/scenes/Game"
import { Lizwan } from "../../src/game/creature/classes/Lizwan"
import { Skeleton } from "../../src/game/creature/monsters/Skeleton"
import { LudensTempest } from "../../src/game/systems/Items/artifact/LudensTempest"
import { TitanicHydra } from "../../src/game/systems/Items/artifact/TitanicHydra"
import { TitanicHydraCone } from "../../src/game/systems/Items/TitanicHydraCone"
import { createCombatArena } from "../support/combatArena"
import { fxTextures } from "../support/fxTextures"
import { FakeAnimationManager } from "../support/fakeAnimationManager"
void Game

function fight(mode: "normal" | "stop" | "retime") {
    const { scene, addEnemy, addPlayer, overlaps, playerTeam } = createCombatArena({ state: "idle" })
    Object.assign(playerTeam, { saveCurrentCharacters() {} })
    Object.assign(scene, { saveProgress() {}, perRoundFx: new Phaser.GameObjects.Group(scene) })
    const caster = addPlayer(new Lizwan(scene, "cast"), 100, 300)
    const mana = new LudensTempest(scene),
        hydra = new TitanicHydra(scene)
    for (const item of [mana, hydra]) expect(caster.requestEquip(item)).toBe(item)
    const edge = new TitanicHydraCone(caster, { x: 300, y: 300 })
    const limit = edge.x + edge.radius
    const positions = [
        [300, 300],
        [320, 301],
        [edge.x - 1, 300],
        [edge.x + 1, 340],
        [limit, 300],
        [limit + 0.1, 300],
        [428, 300],
        [429, 300],
    ]
    const log: unknown[][] = []
    const enemies = positions.map(([x, y], i) => {
        const enemy = addEnemy(new Skeleton(scene, "skeleton"), x, y)
        enemy.health = enemy.maxHealth = 5000
        const take = enemy.takeDamage.bind(enemy)
        vi.spyOn(enemy, "takeDamage").mockImplementation((...args) => {
            const loss = take(...args)
            if (args[5] === mana.name || args[5] === hydra.name) log.push([i, args[5], args[3], loss, enemy.health, args[4]])
            return loss
        })
        return enemy
    })
    const roll = vi.spyOn(caster, "calculateDamage").mockImplementation((value) => ({ value, crit: false }))
    caster.target = enemies[0]
    scene.state = "fighting"
    caster.landAttack() // Lizwan's poison is a prerequisite for her real cast.
    log.length = 0
    roll.mockClear()
    const sprites: Phaser.GameObjects.Sprite[] = []
    const add = scene.perRoundFx.add.bind(scene.perRoundFx)
    vi.spyOn(scene.perRoundFx, "add").mockImplementation((obj) => {
        const sprite = obj as Phaser.GameObjects.Sprite
        const result = add(sprite)
        sprites.push(sprite)
        log.push(["sprite", sprite.depth])
        if (mode === "stop")
            sprite.play = () => {
                sprite.emit("animationstop")
                return sprite
            }
        return result
    })
    if (mode === "retime")
        Object.assign(scene, {
            textures: {
                get(key: string) {
                    const texture = fxTextures.get(key)!
                    texture.customData.clips.play.fps *= 2
                    texture.customData.frames[texture.customData.animations.play[0]].spriteSourceSize.x++
                    return texture
                },
            },
            anims: new FakeAnimationManager(),
        })
    caster.regenMana((1000 * (caster.maxMana - caster.mana - caster.manaPerAttack / 2)) / caster.manaPerSecond)
    expect(log).toEqual([])
    caster.onAttackLand("normal", enemies[0])
    expect(log.map((e) => e.slice(0, 2))).toEqual([
        ["sprite", 1000],
        ...[0, 1, 2, 3, 4, 5, 6].map((i) => [i, mana.name]),
        ...[0, 1, 4].map((i) => [i, hydra.name]),
        ["sprite", 9000],
    ])
    expect(log.filter((e) => e.length > 2).every((e) => e[5] === false)).toBe(true)
    expect(overlaps).toHaveLength(0)
    enemies[7].setPosition(301, 300)
    sprites[0].destroy()
    expect(sprites[1].active).toBe(mode !== "stop")
    sprites[1].emit("animationcomplete")
    expect(enemies[7].takeDamage).not.toHaveBeenCalled()
    const result = { log: [...log], rolls: roll.mock.calls.length }
    // An independent impact with a different center can reach the former outsider.
    enemies[7].setPosition(429, 300)
    caster.emit("afterAttack", enemies[6])
    expect(enemies[7].takeDamage).toHaveBeenCalledOnce()
    for (const sprite of scene.perRoundFx.getChildren()) sprite.destroy()
    return result
}

it("resolves cast before cleave with identical combat on interrupted or retimed clips", () => {
    const reference = fight("normal")
    expect(fight("stop")).toEqual(reference)
    expect(fight("retime")).toEqual(reference)
})
