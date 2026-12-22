import { registerFixtureVisual } from "../support/fixtureVisual"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

// Real Slime, Monster, Creature, EnemyTeam, items and augments run here. Only the Phaser
// engine is replaced by a permissive runtime (see __tests__/support/phaserRuntimeStub.ts).
const phaser = await vi.hoisted(async () => {
    const { createPhaserRuntimeStub } = await import("../support/phaserRuntimeStub")
    const runtime = createPhaserRuntimeStub()
    ;(globalThis as Record<string, unknown>).Phaser = runtime
    return { runtime }
})

vi.mock("phaser", () => {
    const runtime = phaser.runtime
    return new Proxy(
        { __esModule: true },
        {
            get: (target, key) => (key === "default" ? runtime : key in target ? Reflect.get(target, key) : runtime[key]),
            has: () => true,
        }
    )
})

// The scene goes first so modules load in the same order as in the app (avoids import cycles).
import { Game } from "../../src/game/scenes/Game"
import { CreatureGroup } from "../../src/game/creature/CreatureGroup"
import { EnemyTeam } from "../../src/game/creature/monsters/EnemyTeam"
import { Monster } from "../../src/game/creature/monsters/Monster"
import { Slime, slimeSplitHealthThreshold } from "../../src/game/creature/monsters/Slime"
import {
    SLIME_MAX_ACTIVE_SPLIT_CLONES,
    SLIME_MAX_SPLIT_GENERATIONS,
    maxSplitClonesPerLineage,
} from "../../src/game/creature/monsters/SlimeSplitPolicy"
import { BattleTimer } from "../../src/game/systems/BattleTimer"
import { RunProgression, type RunProgressionHost } from "../../src/game/systems/Run/RunProgression"
import { ItemRegistry } from "../../src/game/systems/Items/ItemRegistry"
import { Bramblevest } from "../../src/game/systems/Items/completed/Bramblevest"
import { Titanresolve } from "../../src/game/systems/Items/completed/Titanresolve"
import { Nightedge } from "../../src/game/systems/Items/completed/Nightedge"
import { PowerfulAugment } from "../../src/game/systems/Augment/PowerfulAugment"
import { permissive } from "../support/phaserRuntimeStub"
import { fxTextures } from "../support/fxTextures"
import { FakeAnimationManager } from "../support/fakeAnimationManager"
import { committedAtlasJson } from "../support/creatureWorld"
import { CreatureVisualRegistry } from "../../src/game/creature/visual/CreatureVisualRegistry"
import { scaledMonsterBaseScale, type CreatureProfileOverrides } from "../../src/game/creature/CreatureProfile"

type Timer = { at: number; callback: () => void; removed: boolean }

class Striker extends Monster {
    static override readonly profile: CreatureProfileOverrides = { baseMaxHealth: 1_000_000 }

    constructor(scene: Game) {
        registerFixtureVisual("striker")
        super(scene, "striker")
    }
}

function createArena() {
    const timers: Timer[] = []
    const outcomes: string[] = []
    let now = 0

    const scene = permissive(Object.create(Game.prototype) as Game & Record<string, unknown>)
    Object.assign(scene, {
        state: "fighting",
        endingRound: false,
        manualGameSpeed: 1,
        fastVictory: false,
        floor: 1,
        battleTimer: new BattleTimer(),
        battleTimerHud: { update() {} },
        // Shared creature animations live in the game-wide manager.
        anims: new FakeAnimationManager(),
        textures: permissive(fxTextures),
        add: permissive({ sprite: (x: number, y: number, key: string, frame: string) => new Phaser.GameObjects.Sprite(scene, x, y, key, frame) }),
        cache: { json: { get: committedAtlasJson } },
        grid: permissive({ cols: 7, worldToCell: () => undefined, cellToCenter: () => ({ x: 0, y: 0 }), updateCharacterCount() {} }),
        time: permissive({
            timeScale: 1,
            delayedCall: (delay: number, callback: () => void) => {
                const timer: Timer = { at: now + delay, callback, removed: false }
                timers.push(timer)
                return { getRemaining: () => timer.at - now, remove: () => (timer.removed = true) }
            },
        }),
        onHitFx() {},
        onFloorDefeated: () => outcomes.push("floor-defeated"),
        onPlayerDefeated: () => outcomes.push("player-defeated"),
    })
    scene.battleTimer.start()

    const playerTeam = new CreatureGroup(scene, true) as CreatureGroup & { activeTraits: unknown[] }
    playerTeam.activeTraits = []
    const enemyTeam = new EnemyTeam(scene, true)
    Object.assign(scene, { playerTeam, enemyTeam })

    const striker = new Striker(scene)
    playerTeam.add(striker)
    striker.refreshStats()

    const advance = (delta: number) => {
        now += delta
        for (const timer of timers.filter((item) => !item.removed && item.at <= now)) {
            timer.removed = true
            timer.callback()
        }
    }

    const addSlime = (prepare?: (slime: Slime) => void) => {
        const slime = new Slime(scene)
        prepare?.(slime)
        enemyTeam.add(slime)
        slime.refreshStats()
        return slime
    }

    const slimes = () => enemyTeam.getChildren().filter((monster): monster is Slime => monster instanceof Slime)
    const clones = () => slimes().filter((slime) => slime.isClone)
    const activeClones = () => clones().filter((slime) => slime.active)

    /** Ends every split splash so the halves can cast or split again. */
    const settle = () => advance(10_000)

    /** Every active Slime casts Ooze Bloom, then the splash ends. */
    const castAll = () => {
        for (const slime of slimes()) if (slime.active) slime.castAbility()
        settle()
    }

    /** Pushes one Slime just across its split threshold without killing it. */
    const crossThreshold = (slime: Slime) => {
        slime.health = slime.maxHealth * slimeSplitHealthThreshold + 1
        slime.takeDamage(2, striker, "true")
    }

    return { scene, striker, playerTeam, enemyTeam, outcomes, advance, settle, addSlime, slimes, clones, activeClones, castAll, crossThreshold }
}

afterEach(() => {
    vi.restoreAllMocks()
})

const original = CreatureVisualRegistry.get("slime")!

// Model Phaser's destroy-driven group removal and drive each clip independently.
function trackSplitFx(scene: Game) {
    const active = new Set<Phaser.GameObjects.Sprite>()
    const sprite = vi.fn((x: number, y: number, texture: string) => {
        const fx = new Phaser.GameObjects.Sprite(scene, x, y, texture)
        return Object.assign(fx, {
            setOrigin: (originX: number, originY: number) => Object.assign(fx, { originX, originY }),
            play: vi.fn(),
        })
    })
    Object.assign(scene, {
        add: permissive({ sprite }),
        perRoundFx: {
            add(fx: Phaser.GameObjects.Sprite) {
                active.add(fx)
                fx.once("destroy", () => active.delete(fx))
            },
            clear(_remove: boolean, destroy: boolean) {
                if (destroy) for (const fx of active) fx.destroy()
            },
        },
    })
    return { active, sprite }
}

describe("Slime split limit", () => {

    it('retoma somente o tempo restante de proteção, sem uma nova divisão', () => {
        const source = createArena()
        source.crossThreshold(source.addSlime())
        const [clone] = source.clones()
        const duration = clone.splitRemaining
        source.advance(duration / 2)
        const resumed = createArena()
        const half = resumed.addSlime()
        half.restoreSplit(clone.splitGeneration, clone.baseScale, clone.maxHealth)
        half.resumeDivision(clone.splitRemaining)
        expect(half.splitRemaining).toBe(duration / 2)
        const hp = half.health
        resumed.advance(half.splitRemaining - 1)
        half.takeDamage(1, resumed.striker, 'true')
        expect(half.health).toBe(hp)
        expect(half.isInvulnerable && half.moveLocked && half.attackLocked && half.manaLocked && !half.canBeTargeted).toBe(true)
        resumed.advance(1)
        expect(half.splitRemaining).toBe(0)
        expect(half.isInvulnerable || half.moveLocked || half.attackLocked || half.manaLocked || !half.canBeTargeted).toBe(false)
        half.takeDamage(1, resumed.striker, 'true')
        expect(half.health).toBeLessThan(hp)
        expect(resumed.slimes()).toHaveLength(1)
    })

    it("heals with a following ring and keeps the pending attack at the generation limit", () => {
        const arena = createArena()
        const root = arena.addSlime()
        const play = vi.fn()
        const sprite = vi.fn()
        const ring = permissive({ setPosition: vi.fn(), destroy: vi.fn() })
        const tween = vi.fn((_config: { onUpdate(): void; onComplete(): void }) => ({ stop: vi.fn() }))
        Object.assign(arena.scene, { add: permissive({ sprite, graphics: () => ring }), tweens: { add: tween } })
        Object.assign(root, { play, postFX: null, displayHeight: root.height * root.scale, anims: { get: () => null } })
        root.splitGeneration = SLIME_MAX_SPLIT_GENERATIONS
        root.target = arena.striker
        root.health = root.maxHealth / 2
        root.startAttack()
        const { key } = play.mock.calls[0][0]
        root.startCastingAbility()
        expect(root.health).toBeGreaterThan(root.maxHealth / 2)
        expect(arena.clones()).toHaveLength(0)
        expect(sprite).not.toHaveBeenCalled()
        expect(play).toHaveBeenCalledTimes(1)
        root.setPosition(320, 160)
        const flash = tween.mock.calls[0][0]
        flash.onUpdate()
        expect(ring.setPosition).toHaveBeenLastCalledWith(root.x, root.y - root.displayHeight / 4)
        flash.onComplete()
        expect(ring.destroy).toHaveBeenCalledOnce()
        const before = arena.striker.health
        root.emit("animationupdate", { key }, { index: root.getAttackAnimationImpactFrame(key.split("-")[1]) })
        expect(arena.striker.health).toBeLessThan(before)
    })

    it.each(["ring", "glow"])("ends the healing %s before the surviving Slime returns to preparation", effect => {
        const { scene, addSlime, slimes } = createArena()
        const root = addSlime()
        const progression = new RunProgression(permissive({
            changeLives: (lives: number) => { progression.lives = lives },
            resetFloor: () => scene.resetFloor(),
        }) as RunProgressionHost)
        progression.lives = 2
        const fx = permissive({ destroy: vi.fn() })
        const tween = { stop: vi.fn() }
        const tweens = { add: vi.fn(() => tween), remove: vi.fn() }
        const postFX = { addGlow: vi.fn(() => fx), remove: vi.fn() }
        const setPipeline = vi.fn()
        Object.assign(scene, { add: permissive({ graphics: () => fx }), tweens })
        Object.assign(root, { postFX: effect === "glow" ? postFX : null, getPipelineName: () => "Light2D", setPipeline })
        root.splitGeneration = SLIME_MAX_SPLIT_GENERATIONS
        root.startCastingAbility()
        expect(tweens.add).toHaveBeenCalledOnce()
        expect(fx.destroy).not.toHaveBeenCalled()

        expect(progression.loseRound()).toBe("continue")
        expect(scene.state).toBe("idle")
        expect(slimes()[0]).toBe(root)
        expect(root.active).toBe(true)
        expect(tween.stop).toHaveBeenCalledOnce()
        expect(tweens.remove).toHaveBeenCalledWith(tween)
        expect(fx.destroy).toHaveBeenCalledOnce()
        if (effect === "glow") {
            expect(postFX.remove).toHaveBeenCalledWith(fx)
            expect(setPipeline).toHaveBeenCalledWith("Light2D")
        }
    })

    it.each(["completion", "round end"])("anchors the grown boss and both splashes and removes them on %s", ending => {
        const arena = createArena()
        const root = arena.addSlime()
        root.makeBoss(root.calculateCR() * 4)
        root.setPosition(300, 180).setScale(root.baseScale)
        // StubSprite does not implement Phaser's setOrigin, including the constructor call on clones.
        Object.assign(root, { originY: 0.75 })
        const feet = (unit: Slime) => unit.y + (56 - unit.originY * unit.height) * unit.scaleY
        const floor = feet(root)
        const initialScale = root.scale
        const { active, sprite } = trackSplitFx(arena.scene)
        root.startCastingAbility()
        const halves = [root, ...arena.clones()]
        expect(halves).toHaveLength(2)
        expect(active.size).toBe(3)
        expect(sprite).toHaveBeenCalledTimes(3)
        const bloom = sprite.mock.results[0].value
        expect(active.has(bloom)).toBe(true)
        expect(bloom.play).toHaveBeenCalledWith({ key: root.animator.keyFor("casting"), repeat: 0 })
        expect(bloom.x).toBe(root.x)
        expect(bloom.y).toBeCloseTo(floor)
        expect(bloom.originY * bloom.height).toBeCloseTo(56)
        expect(bloom.scale).toBeGreaterThan(initialScale)
        expect(bloom.scale).toBeCloseTo(root.scale * 2)
        const splashes = [...active].filter(fx => fx !== bloom)
        expect(splashes).toHaveLength(2)
        for (const [i, splash] of splashes.entries()) {
            const half = halves[i]
            expect(splash.x).toBeCloseTo(half.x)
            expect(splash.y).toBeCloseTo(feet(half))
            expect(splash.play).toHaveBeenCalledWith('rig:fx-slime-split-splash:split')
            expect(splash.scale * fxTextures.get('fx-slime-split-splash')!.customData.meta.resolution).toBeCloseTo(half.scale)
        }
        if (ending === "completion") {
            bloom.emit("animationcomplete")
            expect(active.has(bloom)).toBe(false)
            expect(active.size).toBe(2)
            for (const splash of splashes) splash.emit('animationcomplete')
        } else arena.scene.disposeRoundResources()
        expect(active.size).toBe(0)
        for (const splash of splashes) expect(splash.active).toBe(false)
    })

    it.each(['left', 'right', 'up', 'down'] as const)('keeps damage split positions and locks when interrupted facing %s', facing => {
        const arena = createArena()
        const root = arena.addSlime()
        root.facing = facing
        root.setPosition(180, 120)
        root.target = arena.striker
        const roll = vi.spyOn(root, 'randomPointAround').mockReturnValue({x: 230, y: 190})
        Object.assign(arena.scene.grid, { worldToCell: (_x:number, y:number) => ({row: y < 150 ? 0 : 3}) })
        const { active, sprite } = trackSplitFx(arena.scene)
        arena.crossThreshold(root)
        expect(roll).toHaveBeenCalledOnce()
        expect(sprite.mock.calls.map(c => c[2])).toEqual(['fx-slime-split-splash', 'fx-slime-split-splash'])
        const [first, second] = [...active]
        const [clone] = arena.clones()
        expect([clone.x,clone.y,clone.target === arena.striker]).toEqual([230,190,true])
        expect([first.depth,second.depth]).toEqual([-.25,2.75])
        first.emit('animationstop')
        expect(active.size).toBe(1)
        expect(root.isInvulnerable).toBe(true)
        expect(root.canBeTargeted).toBe(false)
        arena.settle()
        expect(root.isInvulnerable).toBe(false)
        expect(root.canBeTargeted).toBe(true)
        expect(second.active).toBe(true)
        clone.die()
        expect(active.has(second)).toBe(false)
    })

    it('uses the resolved wall position and replaces only the re-splitting owner’s sprite', () => {
        const arena = createArena()
        const root = arena.addSlime()
        root.setPosition(40, 140)
        Object.assign(arena.scene, { arenaBounds: { left: 0, right: 500, top: 0, bottom: 500 } })
        vi.spyOn(root, 'randomPointAround').mockReturnValue({ x: -40, y: 145 })
        const { active } = trackSplitFx(arena.scene)
        arena.crossThreshold(root)
        const [first, other] = [...active]
        const [clone] = arena.clones()
        expect(other.x).toBeGreaterThan(0)
        expect(other.x).toBe(clone.x)
        arena.settle()
        root.castAbility()
        expect(first.active).toBe(false)
        expect(other.active).toBe(true)
        expect(active.size).toBe(4) // previous clone, Bloom, two new splashes
        root.reset()
        expect(active.size).toBe(2)
        arena.scene.disposeRoundResources()
        expect(active.size).toBe(0)
    })

    it.each(["missing atlas", "missing frame"])("unlocks both halves after damage with a %s", failure => {
        const arena = createArena()
        const root = arena.addSlime()
        const { active, sprite } = trackSplitFx(arena.scene)
        Object.assign(arena.scene, {
            textures: permissive({
                get(key: string) {
                    if (key !== "fx-slime-split-splash") return fxTextures.get(key)
                    if (failure === "missing atlas") return { customData: {} }
                    return { ...fxTextures.get(key), has: () => false }
                },
            }),
        })

        arena.crossThreshold(root)
        const halves = [root, ...arena.clones()]
        expect(halves).toHaveLength(2)
        expect(sprite).toHaveBeenCalledTimes(2)
        for (const { value } of sprite.mock.results) expect(value.active).toBe(false)
        expect(active.size).toBe(0)
        const expectLocks = (locked: boolean) => {
            for (const half of halves) {
                expect(half.isInvulnerable).toBe(locked)
                expect(half.canBeTargeted).toBe(!locked)
                expect(half.attackLocked).toBe(locked)
                expect(half.moveLocked).toBe(locked)
                expect(half.manaLocked).toBe(locked)
            }
        }
        expectLocks(true)
        arena.settle()
        expectLocks(false)
    })

    it('emits nothing when the arena cannot fit a clone', () => {
        const arena = createArena()
        const root = arena.addSlime()
        const { sprite } = trackSplitFx(arena.scene)
        Object.assign(arena.scene,{arenaBounds:{left:0,right:1,top:0,bottom:1}})
        vi.spyOn(console,'warn').mockImplementation(()=>{})
        arena.crossThreshold(root)
        expect(sprite).not.toHaveBeenCalled()
        expect(root.isInvulnerable).toBe(false)
        expect(arena.activeClones()).toHaveLength(0)
    })

    it("plays Bloom facing the target, with instant split, shared frames and no cast on damage", () => {
        const arena = createArena()
        const root = arena.addSlime()
        root.facing = "left"
        root.target = arena.striker
        const play = vi.fn()
        Object.assign(root, { play })
        const manager = arena.scene.anims as unknown as FakeAnimationManager
        const count = manager.createCalls
        root.startCastingAbility()
        expect(play).toHaveBeenCalledWith({ key: "slime-casting-left", repeat: 0 })
        expect(arena.clones()).toHaveLength(1)
        const clone = arena.clones()[0]
        expect(clone.target).toBe(root.target)
        expect(clone.scale).toBe(root.scale)
        expect(manager.createCalls).toBe(count + 1) // one shared splash clip
        expect(root.attackLocked && root.moveLocked && root.manaLocked).toBe(true)
        arena.settle()
        expect(play).toHaveBeenLastCalledWith("slime-idle-left", true)
        play.mockClear()
        arena.crossThreshold(root)
        expect(arena.clones()).toHaveLength(2)
        expect(play).not.toHaveBeenCalledWith(expect.objectContaining({ key: "slime-casting-left" }))
        root.reset()
        arena.settle()
        expect(root.splitGeneration).toBe(0)
        expect(manager.createCalls).toBe(count + 1)
    })
    it("falls back on the boss when casting is missing; the clone restores only that clip", () => {
        const arena = createArena()
        const root = arena.addSlime()
        const manager = arena.scene.anims as unknown as FakeAnimationManager
        const count = manager.createCalls
        const scale = root.baseScale
        root.makeBoss(root.calculateCR() * 4)
        expect(root.baseScale).toBeCloseTo(scaledMonsterBaseScale(scale, 4))
        const key = root.animator.keyFor("casting")
        manager.remove(key)
        const warn = vi.spyOn(console, "warn").mockImplementation(() => {})
        const play = vi.fn()
        Object.assign(root, { play })
        root.startCastingAbility()
        expect(warn).toHaveBeenCalledWith(expect.stringContaining(key))
        expect(play).not.toHaveBeenCalledWith(expect.objectContaining({ key }))
        expect(play).toHaveBeenCalledWith(root.animator.keyFor("idle"), true)
        expect(arena.clones()).toHaveLength(1)
        expect(manager.exists(key)).toBe(true)
        expect(manager.createCalls).toBe(count + 2) // restored casting and shared splash
    })

    it("repeated casts of one lineage never exceed the generation limit and the size stops growing", () => {
        const arena = createArena()
        const root = arena.addSlime()
        const casts = SLIME_MAX_SPLIT_GENERATIONS * 4

        for (let i = 0; i < casts; i++) arena.castAll()

        expect(arena.clones().length).toBe(maxSplitClonesPerLineage())
        expect(arena.slimes().every((slime) => slime.splitGeneration <= SLIME_MAX_SPLIT_GENERATIONS)).toBe(true)

        const scalesAtLimit = arena.slimes().map((slime) => slime.baseScale)
        arena.castAll()
        expect(arena.slimes().map((slime) => slime.baseScale)).toEqual(scalesAtLimit)
        expect(arena.clones().length).toBe(maxSplitClonesPerLineage())
        expect(root.active).toBe(true)
    })

    it("Titan grows the original Slime from its post-split size and removes only that growth", () => {
        const arena = createArena()
        const item = new Titanresolve(arena.scene)
        const root = arena.addSlime(slime => slime.equipItem(item, true))
        const originalScale = root.baseScale
        crossAndSettle(arena, root)
        const splitScale = root.baseScale
        expect(splitScale).toBeLessThan(originalScale)
        expect(item.stacks).toBe(1)
        for (let i = 1; i < 24; i++) root.takeDamage(1, arena.striker, "true")
        expect(root.scale).toBeCloseTo(splitScale)
        root.takeDamage(1, arena.striker, "true")
        expect(item.stacks).toBe(25)
        expect(root.scale).toBeCloseTo(splitScale * 1.5)
        root.baseScale = originalScale
        root.detachItem(item)
        expect(root.scale).toBeCloseTo(splitScale)
    })

    it("keeps Titan growth on the original when hit 25 itself splits the Slime", () => {
        const arena = createArena()
        const item = new Titanresolve(arena.scene)
        const root = arena.addSlime(slime => slime.equipItem(item, true))
        const originalScale = root.baseScale
        for (let i = 0; i < 24; i++) root.takeDamage(1, arena.striker, "true")
        expect(item.stacks).toBe(24)
        expect(root.scale).toBeCloseTo(originalScale)

        arena.crossThreshold(root)
        expect(item.stacks).toBe(25)
        expect(root.baseScale).toBeLessThan(originalScale)
        expect(root.scale).toBeCloseTo(root.baseScale * 1.5)
        const [clone] = arena.clones()
        expect(clone.scale).toBeCloseTo(clone.baseScale)

        arena.settle()
        root.takeDamage(1, arena.striker, "true")
        expect(root.scale).toBeCloseTo(root.baseScale * 1.5)
        root.detachItem(item)
        expect(root.scale).toBeCloseTo(root.baseScale)
        expect(root.listenerCount("scale-rebuilt")).toBe(0)
    })

    it("splits by damage respect the same lineage limit", () => {
        const arena = createArena()
        // a large Slime, so only the generation limit (not the size floor) can stop it
        arena.addSlime((slime) => (slime.baseScale = 2 ** (SLIME_MAX_SPLIT_GENERATIONS + 3)))

        for (let round = 0; round < SLIME_MAX_SPLIT_GENERATIONS * 3; round++) {
            for (const slime of arena.slimes()) if (slime.active) arena.crossThreshold(slime)
            arena.settle()
        }

        expect(arena.clones().length).toBe(maxSplitClonesPerLineage())
        expect(arena.slimes().every((slime) => slime.splitGeneration === SLIME_MAX_SPLIT_GENERATIONS)).toBe(true)
    })

    it("several lineages splitting together never pass the active clone cap", () => {
        const arena = createArena()
        const lineages = Math.ceil(SLIME_MAX_ACTIVE_SPLIT_CLONES / maxSplitClonesPerLineage()) + 2
        for (let i = 0; i < lineages; i++) arena.addSlime()

        for (let i = 0; i < SLIME_MAX_SPLIT_GENERATIONS * 4; i++) {
            for (const slime of arena.slimes()) {
                if (!slime.active) continue
                slime.castAbility()
                expect(arena.activeClones().length).toBeLessThanOrEqual(SLIME_MAX_ACTIVE_SPLIT_CLONES)
            }
            arena.settle()
        }

        expect(arena.activeClones().length).toBe(SLIME_MAX_ACTIVE_SPLIT_CLONES)
    })

    it("damage splits compete for the same active clone cap: refused while full, allowed again once a slot frees up", () => {
        const arena = createArena()
        fillCloneCap(arena)

        const eligible = findEligible(arena)
        expect(eligible).toBeDefined()
        const members = arena.enemyTeam.getChildren().length
        const delayedCall = vi.spyOn(arena.scene.time, "delayedCall")

        arena.crossThreshold(eligible!)

        expect(arena.enemyTeam.getChildren().length).toBe(members)
        expect(delayedCall).not.toHaveBeenCalled()
        expect(eligible!.canBeTargeted).toBe(true)

        const freed = arena.activeClones().find((clone) => clone !== eligible)!
        freed.takeDamage(freed.health * 10, arena.striker, "true")
        expect(freed.active).toBe(false)
        expect(arena.activeClones().length).toBe(SLIME_MAX_ACTIVE_SPLIT_CLONES - 1)

        arena.crossThreshold(eligible!)

        expect(arena.enemyTeam.getChildren().length).toBe(members + 1)
        expect(delayedCall).toHaveBeenCalled()
        expect(arena.activeClones().length).toBe(SLIME_MAX_ACTIVE_SPLIT_CLONES)
    })

    it("a lethal basic attack that fills the victim's mana at the cap does not revive it nor spawn a clone", () => {
        const arena = createArena()
        fillCloneCap(arena)

        const victim = arena.activeClones().find((clone) => clone.splitGeneration < SLIME_MAX_SPLIT_GENERATIONS)
        expect(victim).toBeDefined()
        expect(victim!.manaOnHit).toBeGreaterThan(0)
        victim!.mana = victim!.maxMana - victim!.manaOnHit
        victim!.health = 1
        const members = arena.enemyTeam.getChildren().length
        const kills: unknown[] = []
        arena.striker.on("kill", (killed: unknown) => kills.push(killed))
        const casts = vi.fn()
        victim!.on("cast", casts)

        arena.striker.onAttackLand("true", victim)
        arena.settle()

        expect(victim!.active).toBe(false)
        expect(victim!.health).toBeLessThanOrEqual(0)
        expect(arena.enemyTeam.getChildren().length).toBe(members)
        expect(arena.activeClones().length).toBe(SLIME_MAX_ACTIVE_SPLIT_CLONES - 1)
        expect(casts).not.toHaveBeenCalled()
        expect(kills).toEqual([victim])
    })

    it("thorns that kill the last player unit on the threshold-crossing hit end the round without a split", () => {
        const arena = createArena()
        const slime = arena.addSlime((created) => created.equipItem(new Bramblevest(arena.scene), true))
        const members = arena.enemyTeam.getChildren().length
        const generation = slime.splitGeneration
        const scale = slime.baseScale
        // the last player unit dies to the Bramble Vest reply of its own hit
        arena.striker.health = 1
        const delayedCall = vi.spyOn(arena.scene.time, "delayedCall")

        slime.health = slime.maxHealth * slimeSplitHealthThreshold + 1
        arena.striker.onAttackLand("true", slime, 2)

        expect(arena.striker.active).toBe(false)
        expect(arena.scene.state).toBe("idle")
        expect(slime.active).toBe(true)
        expect(slime.health).toBeGreaterThan(0)
        expect(slime.health).toBeLessThanOrEqual(slime.maxHealth * slimeSplitHealthThreshold)
        expect(arena.enemyTeam.getChildren().length).toBe(members)
        expect(arena.clones()).toHaveLength(0)
        expect(slime.splitGeneration).toBe(generation)
        expect(slime.baseScale).toBe(scale)
        expect(slime.canBeTargeted).toBe(true)
        // only the deferred round resolution is scheduled, no split splash
        expect(delayedCall.mock.calls.every(([delay]) => delay === 0)).toBe(true)

        arena.settle()
        expect(arena.outcomes).toEqual(["player-defeated"])
    })

    it("a refused split leaves the parent untouched and creates nothing", () => {
        const arena = createArena()
        const root = arena.addSlime()
        root.equipItem(new Bramblevest(arena.scene), true)
        root.refreshStats()
        for (let i = 0; i < SLIME_MAX_SPLIT_GENERATIONS; i++) arena.castAll()

        const atLimit = arena.slimes()
        const members = arena.enemyTeam.getChildren().length
        const parent = atLimit[0]
        const before = { health: 0, maxHealth: parent.maxHealth, scale: parent.baseScale, items: parent.items.size }
        parent.health = parent.maxHealth * slimeSplitHealthThreshold + 1
        before.health = parent.health
        const create = vi.spyOn(ItemRegistry, "create")
        const delayedCall = vi.spyOn(arena.scene.time, "delayedCall")

        parent.takeDamage(2, arena.striker, "true")
        expect(parent.health).toBe(before.health - 2)
        parent.castAbility()

        expect(arena.enemyTeam.getChildren().length).toBe(members)
        expect(create).not.toHaveBeenCalled()
        expect(delayedCall).not.toHaveBeenCalled()
        expect(parent.active).toBe(true)
        expect(parent.canBeTargeted).toBe(true)
        expect(parent.attackLocked).toBe(false)
        expect(parent.moveLocked).toBe(false)
        expect(parent.maxHealth).toBe(before.maxHealth)
        expect(parent.baseScale).toBe(before.scale)
        expect(parent.items.size).toBe(before.items)
        // the cast at the limit still heals
        expect(parent.health).toBeGreaterThan(before.health - 2)
    })

    it("before the limit, the clone inherits the scaled encounter stats, items and augments of its parent", () => {
        const arena = createArena()
        arena.enemyTeam.augments.add(new PowerfulAugment())
        const fresh = new Slime(arena.scene)
        const parent = arena.addSlime((slime) => {
            slime.makeBoss(50)
            slime.equipItem(new Bramblevest(arena.scene), true)
            slime.equipItem(new Nightedge(arena.scene), true)
        })
        const parentStats = { attackDamage: parent.attackDamage, abilityPower: parent.abilityPower, armor: parent.armor, maxMana: parent.maxMana }
        expect(parent.baseAttackDamage).toBeGreaterThan(fresh.baseAttackDamage)

        crossAndSettle(arena, parent)

        const [clone] = arena.clones()
        expect(clone).toBeDefined()
        expect(clone.baseAttackDamage).toBe(parent.baseAttackDamage)
        expect(clone.baseAbilityPower).toBe(parent.baseAbilityPower)
        expect(clone.baseMaxMana).toBe(parent.baseMaxMana)
        expect(clone.baseManaOnHit).toBe(parent.baseManaOnHit)
        expect({ attackDamage: clone.attackDamage, abilityPower: clone.abilityPower, armor: clone.armor, maxMana: clone.maxMana }).toEqual(parentStats)
        expect(clone.boss).toBe(false)
        expect(clone.isClone).toBe(true)
        expect(clone.splitGeneration).toBe(parent.splitGeneration)
        expect(clone.maxHealth).toBe(parent.maxHealth)
        expect(clone.baseScale).toBe(parent.baseScale)

        const parentItems = [...parent.items]
        const cloneItems = [...clone.items]
        expect(cloneItems.map((item) => item.key).sort()).toEqual(parentItems.map((item) => item.key).sort())
        expect(cloneItems.every((item) => !parentItems.includes(item) && item.user === clone)).toBe(true)
    })

    it("the fight still ends: every unit dies once, the floor is defeated once", () => {
        const arena = createArena()
        for (let i = 0; i < 3; i++) arena.addSlime()
        const kills: unknown[] = []
        arena.striker.on("kill", (victim: unknown) => kills.push(victim))

        let peak = 0
        for (let step = 0; step < 10_000 && arena.scene.state === "fighting"; step++) {
            const alive = arena.slimes().filter((slime) => slime.active)
            peak = Math.max(peak, alive.length)
            // enemies cast regularly while the striker hits the first targetable Slime
            if (step % 5 === 0) for (const slime of alive) if (slime.canBeTargeted) slime.castAbility()
            const target = alive.find((slime) => slime.canBeTargeted)
            target?.takeDamage(target.maxHealth * 0.3, arena.striker, "true")
            arena.advance(100)
        }
        arena.settle()

        expect(arena.scene.state).toBe("idle")
        expect(arena.outcomes).toEqual(["floor-defeated"])
        expect(arena.slimes().every((slime) => !slime.active)).toBe(true)
        expect(peak).toBeLessThanOrEqual(3 + SLIME_MAX_ACTIVE_SPLIT_CLONES)
        expect(arena.clones().length).toBeLessThanOrEqual(3 * maxSplitClonesPerLineage())
        expect(kills.length).toBe(arena.slimes().length)
        expect(new Set(kills).size).toBe(kills.length)
    })

    it("a new round starts clean: clones removed, the root back to generation zero and able to split again", () => {
        const arena = createArena()
        const root = arena.addSlime()
        const originalScale = root.baseScale
        for (let i = 0; i < SLIME_MAX_SPLIT_GENERATIONS + 1; i++) arena.castAll()
        expect(root.splitGeneration).toBe(SLIME_MAX_SPLIT_GENERATIONS)

        arena.enemyTeam.reset()

        expect(arena.clones()).toHaveLength(0)
        expect(arena.slimes()).toEqual([root])
        expect(root.splitGeneration).toBe(0)
        expect(root.baseScale).toBe(originalScale)

        arena.castAll()
        expect(arena.clones()).toHaveLength(1)
    })
})

/** Several lineages cast until the shared active clone cap is reached. */
function fillCloneCap(arena: ReturnType<typeof createArena>) {
    const lineages = Math.ceil(SLIME_MAX_ACTIVE_SPLIT_CLONES / maxSplitClonesPerLineage()) + 2
    for (let i = 0; i < lineages; i++) arena.addSlime()
    for (let i = 0; i < SLIME_MAX_SPLIT_GENERATIONS * 4 && arena.activeClones().length < SLIME_MAX_ACTIVE_SPLIT_CLONES; i++) arena.castAll()
    expect(arena.activeClones().length).toBe(SLIME_MAX_ACTIVE_SPLIT_CLONES)
}

/** An active Slime that only the clone cap keeps from splitting by damage. */
function findEligible(arena: ReturnType<typeof createArena>) {
    return arena.slimes().find((slime) => slime.active && slime.canBeTargeted && slime.splitGeneration < SLIME_MAX_SPLIT_GENERATIONS && slime.scale * 64 > 16)
}

function crossAndSettle(arena: ReturnType<typeof createArena>, slime: Slime) {
    arena.crossThreshold(slime)
    arena.settle()
}
