import { afterEach, expect, it, vi } from "vitest"
import { EventEmitter } from "node:events"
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
                get: (obj, key) => (key === "default" ? runtime : key in obj ? Reflect.get(obj, key) : runtime[key]),
                has: () => true,
            },
        ),
)
import "../../src/game/scenes/Game"
import { Sorita } from "../../src/game/creature/classes/Sorita"
import { Zombie } from "../../src/game/creature/monsters/Zombie"
import { ItemRegistry } from "../../src/game/systems/Items/ItemRegistry"
import { createCombatArena } from "../support/combatArena"

afterEach(() => vi.restoreAllMocks())
function setup() {
    const arena = createCombatArena(),
        { scene } = arena
    const u = arena.addPlayer(new Sorita(scene, "dice"), 100, 100)
    const numbers: Phaser.GameObjects.Text[][] = []
    const groups: Phaser.GameObjects.Sprite[] = []
    Object.assign(scene.add, {
        text: (x: number, y: number, text: string) =>
            Object.assign(new Phaser.GameObjects.Sprite(scene, x, y, ""), {
                text,
                setShadow() {
                    return this
                },
                setText(value: string) {
                    this.text = value
                    return this
                },
            }),
        container: (x: number, y: number, list: Phaser.GameObjects.Text[]) => {
            numbers.push(list)
            const group = new Phaser.GameObjects.Sprite(scene, x, y, "")
            groups.push(group)
            return group
        },
    })
    return { arena, scene, u, numbers, groups }
}

it("keeps destiny, immediate hits and new visible feedback across successive mana cycles", () => {
    const { arena, scene, u, numbers, groups } = setup()
    const victim = arena.addEnemy(new Zombie(scene), 140, 100)
    victim.maxHealth = victim.health = 5000
    const invalid = arena.addEnemy(new Zombie(scene), 110, 100)
    invalid.active = false
    u.target = invalid
    u.destinyRolls = 6
    const begin = u.startCastingAbility.bind(u),
        mana: number[] = []
    u.startCastingAbility = () => {
        mana.push(u.mana)
        begin()
    }
    const damage = vi.spyOn(victim, "takeDamage")
    const between = vi.spyOn(Phaser.Math, "Between"),
        angle = vi.spyOn(Phaser.Math, "FloatBetween")
    const crit = vi.spyOn(u, "tryCrit").mockReturnValue(true)
    const point = vi.spyOn(u, "randomPointAround")
    for (const face of [1, 2, 3, 4, 5, 6]) {
        between.mockClear().mockReturnValueOnce(face).mockReturnValueOnce(1)
        for(let i=2;i<u.destinyRolls;i++)between.mockReturnValueOnce(1)
        angle.mockClear()
        const before = victim.health,
            offset = numbers.length
        u.regenMana(((u.maxMana - u.mana) * 1000) / u.manaPerSecond - 1)
        u.regenMana(0)
        expect(damage).toHaveBeenCalledTimes(face - 1)
        u.regenMana(2)
        expect(mana[face - 1]).toBe(u.maxMana)
        expect(u.mana).toBe(0)
        expect(u.target).toBe(victim)
        expect(damage).toHaveBeenCalledTimes(face)
        expect(damage.mock.lastCall?.slice(1, 4)).toEqual([u, face === 6 ? "true" : "normal", true])
        expect(crit).toHaveBeenCalledTimes(Math.min(face, 5))
        expect(point).toHaveBeenCalledTimes(face)
        expect(between.mock.calls.filter(([, max]) => max === 6)).toHaveLength(u.destinyRolls)
        expect(angle.mock.calls.filter(([, max]) => max === Math.PI * 2)).toHaveLength(1)
        const loss = before - victim.health
        expect(loss).toBeGreaterThan(0)
        const [die, layers] = numbers.slice(offset)
        const [graphic, damageText] = groups.slice(offset)
        const origin = point.mock.results.at(-1)!.value
        expect([graphic.x, graphic.y]).toEqual([origin.x, origin.y])
        expect(graphic.alpha).toBeGreaterThan(0)
        expect(damageText.visible).toBe(true)
        expect(damageText.alpha).toBe(1)
        expect(Math.abs(damageText.x - victim.x)).toBeLessThanOrEqual(2)
        expect(damageText.y).toBe(victim.y - 18)
        expect(layers).toHaveLength(2)
        expect(die[1].text).toBe(String(face))
        expect(die[1].visible).toBe(true)
        for (const layer of layers) {
            expect(layer.visible).toBe(true)
            expect(layer.text).toBe(String(Math.round(loss)))
        }
    }
    expect(new Set(numbers.flat()).size).toBe(numbers.flat().length)
    victim.emit("died")
    expect(groups.at(-2)!.active).toBe(true)
})

it("renders the lethal six once before disposing the last enemy's round", () => {
    const { arena, scene, u, numbers, groups } = setup()
    const events = new EventEmitter(), render = new EventEmitter()
    const round = new Set<Phaser.GameObjects.GameObject>()
    Object.assign(scene, {
        events, game: { events: render },
        perRoundFx: {
            add: (object: Phaser.GameObjects.GameObject) => round.add(object),
            remove: (object: Phaser.GameObjects.GameObject) => round.delete(object),
        },
    })
    const setFrame = vi.fn()
    const create = scene.add.sprite.bind(scene.add)
    const sprite = vi.spyOn(scene.add, "sprite").mockImplementation((...args) => Object.assign(create(...args), { setFrame }))
    vi.spyOn(scene, "saveProgress").mockImplementation(() => undefined)
    const victim = arena.addEnemy(new Zombie(scene), 140, 100)
    victim.health = 1
    u.target = victim
    vi.spyOn(u, "rollDestiny").mockImplementation(sides => sides === 6 ? 6 : 50)
    u.regenMana(((u.maxMana - u.mana) * 1000) / u.manaPerSecond + 1)
    expect(victim.active).toBe(false)
    expect(scene.state).toBe("idle")
    expect(scene.roundFlow.isEnding).toBe(true)
    const group = groups[0]
    expect(group.active).toBe(true)
    expect(round.has(group)).toBe(false)
    expect(sprite).toHaveBeenCalledWith(0, 0, "fx-sorita-dice-6", "sorita-dice-6-0")
    const frames = scene.textures.get("fx-sorita-dice-6").customData.animations.play
    expect(setFrame).toHaveBeenCalledWith(frames[Math.floor(frames.length / 2)])
    expect(numbers[0][1].text).toBe("6")
    expect(numbers[0].every(child => child.visible && child.active)).toBe(true)
    expect([group.visible, group.scaleX, group.alpha]).toEqual([true, 1, 1])
    render.emit("postrender")
    expect(group.active).toBe(false)
    expect(render.listenerCount("postrender")).toBe(0)
    expect(events.listenerCount("gamestate")).toBe(0)
    arena.flushTimers()
    expect(arena.outcomes).toEqual(["victory"])
})

it("aborts without a victim and only rolls passive loot for encounter deaths", () => {
    const { scene, u, numbers } = setup()
    const roll = vi.spyOn(u, "rollDestiny").mockReturnValue(100)
    const bag = vi.spyOn(scene, "addItemToBag").mockImplementation(() => undefined)
    const item = vi.spyOn(ItemRegistry, "randomArtifact").mockReturnValue({} as ReturnType<typeof ItemRegistry.randomArtifact>)
    const save = vi.spyOn(scene, "saveProgress").mockImplementation(() => undefined)
    u.regenMana((u.maxMana * 1000) / u.manaPerSecond)
    expect(numbers).toHaveLength(0)
    scene.enemyTeam.emit("died", { master: u })
    scene.enemyTeam.emit("died", { isClone: true })
    expect(roll).not.toHaveBeenCalled()
    scene.enemyTeam.emit("died", {})
    expect(roll).toHaveBeenCalledExactlyOnceWith(100)
    expect(bag).toHaveBeenCalledExactlyOnceWith(item.mock.results[0].value, { from: { x: u.x, y: u.y } })
    expect(save).toHaveBeenCalledTimes(1)
})
