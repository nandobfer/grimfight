import "../support/skeletonRuntime"
import "../../src/game/scenes/Game"
import { expect, it, vi } from "vitest"
import sharp from "sharp"
import { fxTextures } from "../support/fxTextures"
import { showDamageText } from "../../src/game/ui/DamageNumbers"
import { createCombatArena } from "../support/combatArena"
import { Helyna } from "../../src/game/creature/classes/Helyna"
import { MonsterRegistry } from "../../src/game/creature/monsters/MonsterRegistry"
import { AdventureController } from "../../src/game/systems/Adventure/AdventureController"
import { AdventureEncounter } from "../../src/game/systems/Adventure/AdventureEncounter"
import { pendingCombat, resumeCombat } from "../../src/game/systems/Adventure/Expedition/AdventurePendingCombat"
import { FANDRAL_FLAME_SLASH_IMPACT_PROGRESS as threshold } from "../../src/game/creature/classes/FandralFlameSlash"

vi.mock("../../src/game/ui/DamageNumbers", () => ({ showDamageText: vi.fn() }))

it.each([-1, 1])("retoma a clivagem junto ao impacto (lado %i) e só acerta uma vez", async (side) => {
    const { scene, addPlayer, addEnemy } = createCombatArena()
    const hero = addPlayer(new Helyna(scene, "h"), 40, 40) as Helyna
    const enemy = addEnemy(MonsterRegistry.create("zombie", scene), 75, 40)
    Object.assign(enemy.body!, { x: enemy.x - 16, y: enemy.y - 16 })
    hero.control = new AdventureController(hero, new AdventureEncounter("a", "b"), [])
    type Counter = { duration: number; onUpdate(t: { getValue(): number }): void; onComplete(): void; onStop(): void }
    let tween!: Counter
    Object.assign(scene, {
        events: new Phaser.Events.EventEmitter(),
        time: { delayedCall: () => ({ remove() {}, getRemaining: () => 1000 }) },
    })
    Object.assign(scene.tweens, {
        addCounter(c: Counter) {
            tween = c
            return { stop: c.onStop }
        },
        remove() {},
    })
    hero.restoreForm({ form: "bear", remaining: 1000, pending: false, rake: 0, energy: 0, rage: 0 })
    hero.target = enemy
    const text = vi.mocked(showDamageText).mockClear()
    const hp = enemy.health
    const sprites: Phaser.GameObjects.Sprite[] = []
    Object.assign(scene, { grid: undefined, perRoundFx: { add: (sprite: Phaser.GameObjects.Sprite) => sprites.push(sprite) } })
    const makeSprite = scene.add.sprite.bind(scene.add)
    const frames = new Map<Phaser.GameObjects.Sprite, string>()
    vi.spyOn(scene.add, "sprite").mockImplementation((x, y, key, frame) => {
        const sprite = makeSprite(x, y, key, frame)
        if (key === "fx-bear-cleave") Object.assign(sprite, { setFrame: (name: string) => frames.set(sprite, name) })
        return sprite
    })
    const damage = vi.spyOn(enemy, "takeDamage")
    hero.landAttack()
    const initial = tween
    const advance = (fraction: number) => tween.onUpdate({ getValue: () => fraction })
    const impact = Math.acos(1 - 2 * threshold) / Math.PI
    const checkpoint = impact + side * 0.001
    advance(checkpoint)
    const ids = new Map([[enemy, "victim"]])
    const saved = JSON.parse(JSON.stringify(pendingCombat(hero, ids, 0)))
    expect(saved.cleaves[0]).toMatchObject({ target: "victim", impacted: side > 0 })
    expect(damage).toHaveBeenCalledTimes(side > 0 ? 1 : 0)
    const checkpointHp = enemy.health
    if (side < 0) expect(checkpointHp).toBe(hp)
    else expect(checkpointHp).toBeLessThan(hp)
    expect(text).toHaveBeenCalledTimes(side > 0 ? 1 : 0)
    const original = sprites[0]
    initial.onStop()
    hero.target = undefined
    resumeCombat(hero, saved, new Map([["victim", enemy]]))
    expect(tween.duration).toBeCloseTo(saved.cleaves[0].remaining)
    expect(hero.pendingCleaves(ids)).toEqual(saved.cleaves)
    expect(enemy.health).toBe(checkpointHp)
    const slash = sprites.at(-1)!
    expect(slash).not.toBe(original)
    expect(original.active).toBe(false)
    expect(slash.active && slash.visible && slash.alpha > 0 && slash.scale > 0).toBe(true)
    const frame = frames.get(slash)!
    expect(frame).toBe(frames.get(original))
    expect(slash.x).toBeCloseTo(original.x)
    expect(slash.y).toBeCloseTo(original.y)
    const atlas = fxTextures.get("fx-bear-cleave")!.customData
    expect(atlas.animations.play).toContain(frame)
    const { x, y, w, h } = atlas.frames[frame].frame
    const alpha = await sharp("public/assets/particles/rig/bear-cleave.png")
        .extract({ left: x, top: y, width: w, height: h }).extractChannel("alpha").raw().toBuffer()
    expect(alpha.some(value => value > 0)).toBe(true)
    const resumed = tween
    if (side < 0) {
        const untilHit = (impact - checkpoint) / (1 - checkpoint)
        advance(untilHit / 2)
        expect(enemy.health).toBe(checkpointHp)
        expect(text).not.toHaveBeenCalled()
        advance(untilHit * 2)
        expect(enemy.health).toBeLessThan(checkpointHp)
    } else expect(enemy.health).toBe(checkpointHp)
    const after = enemy.health
    resumed.onUpdate({ getValue: () => 1 })
    expect(frames.get(slash)).toBe(atlas.animations.play.at(-1))
    resumed.onComplete()
    expect(enemy.health).toBe(after)
    expect(hp - after).toBeCloseTo(damage.mock.results[0].value)
    expect(text).toHaveBeenCalledOnce()
    expect(text).toHaveBeenCalledWith(scene, enemy.x, enemy.y, Math.round(hp - after), expect.anything())
    expect(slash.active).toBe(false)
    expect(damage).toHaveBeenCalledOnce()
    expect(hero.pendingCleaves(ids)).toEqual([])
    scene.events.emit("gamestate", "idle")
})
