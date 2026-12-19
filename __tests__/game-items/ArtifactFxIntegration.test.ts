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

class TextLayer extends Phaser.GameObjects.Sprite {
    text = ""
    setText(text: string) {
        this.text = text
        return this
    }
    setOrigin() {
        return this
    }
    setShadow() {
        return this
    }
}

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
    const numbers: (Phaser.GameObjects.Sprite & { layers: TextLayer[] })[] = []
    Object.assign(scene.add, {
        text: () => new TextLayer(scene, 0, 0, ""),
        container: (x: number, y: number, layers: TextLayer[]) => {
            const entry = Object.assign(new Phaser.GameObjects.Sprite(scene, x, y, ""), { layers })
            numbers.push(entry)
            return entry
        },
    })
    const losses = positions.map(() => 0)
    const enemies = positions.map(([x, y], i) => {
        const enemy = addEnemy(new Skeleton(scene, "skeleton"), x, y)
        enemy.health = enemy.maxHealth = 5000
        const take = enemy.takeDamage.bind(enemy)
        vi.spyOn(enemy, "takeDamage").mockImplementation((...args) => {
            const before = enemy.health,
                start = numbers.length
            const loss = take(...args)
            if (args[5] === mana.name || args[5] === hydra.name) {
                const delta = before - enemy.health
                expect(delta).toBeGreaterThan(0)
                expect(delta).toBeCloseTo(loss)
                losses[i] += delta
                if (i === 0) {
                    const emitted = numbers.slice(start)
                    expect(emitted).toHaveLength(1)
                    expect(emitted[0]).toMatchObject({ x: enemy.x, y: enemy.y - 18, visible: true, alpha: 1 })
                    expect(emitted[0].layers).toHaveLength(2)
                    for (const layer of emitted[0].layers)
                        expect(layer).toMatchObject({ text: String(Math.round(delta)), visible: true, alpha: 1 })
                }
                log.push([i, args[5], args[3], loss, enemy.health, args[4]])
            }
            return loss
        })
        return enemy
    })
    const roll = vi.spyOn(caster, "calculateDamage").mockImplementation((value) => ({ value, crit: false }))
    caster.target = enemies[0]
    scene.state = "fighting"
    caster.landAttack() // Lizwan's poison is a prerequisite for her real cast.
    log.length = 0
    losses.fill(0)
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
    const animations = new FakeAnimationManager()
    if (mode === "retime")
        Object.assign(scene, {
            textures: {
                get(key: string) {
                    const texture = fxTextures.get(key)!
                    texture.customData.clips.play.fps *= 2
                    return texture
                },
            },
            anims: animations,
        })
    caster.regenMana((1000 * (caster.maxMana - caster.mana - caster.manaPerAttack / 2)) / caster.manaPerSecond)
    expect(log).toEqual([])
    const initial = enemies.map((enemy) => enemy.health)
    caster.onAttackLand("normal", enemies[0])
    // Only the primary also takes the basic attack and Lizwan's own ability.
    for (let i = 1; i < enemies.length; i++) expect(initial[i] - enemies[i].health).toBeCloseTo(losses[i])
    expect(enemies[7].health).toBe(initial[7])
    if (mode === "retime") {
        for (const key of ["fx-ludens-tempest", "fx-titanic-hydra"]) {
            const clip = [...animations.animations.values()].find((a) => a.frames[0].textureKey === key)
            expect(clip?.frameRate).toBe(2 * fxTextures.get(key)!.customData.clips.play.fps)
        }
    }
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
    caster.emit("attack-impact", enemies[6])
    expect(enemies[7].takeDamage).toHaveBeenCalledOnce()
    for (const sprite of scene.perRoundFx.getChildren()) sprite.destroy()
    return result
}

it("resolves cast before cleave with identical combat on interrupted or retimed clips", () => {
    const reference = fight("normal")
    expect(fight("stop")).toEqual(reference)
    expect(fight("retime")).toEqual(reference)
})
