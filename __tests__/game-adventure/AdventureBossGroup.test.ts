import { describe, expect, it, vi } from "vitest"
const runtime = await vi.hoisted(async () => {
    const { createPhaserRuntimeStub } = await import("../support/phaserRuntimeStub")
    return Object.assign(globalThis, { Phaser: createPhaserRuntimeStub() }).Phaser
})
vi.mock("phaser", () => new Proxy({ __esModule: true }, {
    get: (o, k) => k === "default" ? runtime : k in o ? Reflect.get(o, k) : Reflect.get(runtime, k), has: () => true,
}))
import { createCreatureScene } from "../support/creatureWorld"
import { permissive } from "../support/phaserRuntimeStub"
import { CharacterRegistry } from "../../src/game/creature/CharacterRegistry"
import { CreatureGroup } from "../../src/game/creature/CreatureGroup"
import { EnemyTeam } from "../../src/game/creature/monsters/EnemyTeam"
import { MonsterRegistry } from "../../src/game/creature/monsters/MonsterRegistry"
import { monsterNames } from "../../src/game/creature/monsters/MonsterRoster"
import { Slime, slimeSplitHealthThreshold } from "../../src/game/creature/monsters/Slime"
import type { Creature } from "../../src/game/creature/Creature"
import type { Game } from "../../src/game/scenes/Game"
import { AdventureEncounter } from "../../src/game/systems/Adventure/AdventureEncounter"
import type { DungeonNavigation } from "../../src/game/systems/Adventure/Dungeon/DungeonNavigation"
import { dungeons } from "../../src/game/systems/Adventure/Dungeon/DungeonThemeRegistry"
import { AdventureBoss } from "../../src/game/systems/Adventure/Expedition/AdventureBoss"
import { bossEntry } from "../../src/game/systems/Adventure/Expedition/AdventureBossCatalog"
import { AdventureBossGroup } from "../../src/game/systems/Adventure/Expedition/AdventureBossGroup"
import { bossPattern, bossPlan } from "../../src/game/systems/Adventure/Expedition/AdventureBossPlan"
import { bossReference, promoteBoss } from "../../src/game/systems/Adventure/Expedition/AdventureBossPromotion"
import { bossPromotion, scaleEnemy } from "../../src/game/systems/Adventure/Expedition/AdventureBalance"
import { CombatClock } from "../../src/game/systems/CombatClock"

type Timer = { at: number; callback: () => void; removed: boolean }
function arena() {
    const timers: Timer[] = []
    let now = 0
    const combatClock = new CombatClock()
    const { scene } = createCreatureScene({
        state: "fighting",
        floor: 1,
        combatClock,
        perRoundFx: permissive({ add() {} }),
        time: permissive({
            timeScale: 1,
            delayedCall: (delay: number, callback: () => void) => {
                const timer = { at: now + delay, callback, removed: false }
                timers.push(timer)
                return { remove: () => (timer.removed = true) }
            },
        }),
        onHitFx() {},
    })
    const playerTeam = new CreatureGroup(scene, true) as CreatureGroup & { activeTraits: unknown[] }
    playerTeam.activeTraits = []
    const enemyTeam = new EnemyTeam(scene, true)
    Object.assign(scene, { playerTeam, enemyTeam })
    const hero = CharacterRegistry.create("arthas", scene, "hero")
    playerTeam.add(hero)
    hero.refreshStats()
    const advance = (ms: number) => {
        now += ms
        for (const t of timers.filter((t) => !t.removed && t.at <= now)) {
            t.removed = true
            t.callback()
        }
    }
    return { scene, hero, enemyTeam, advance }
}
const nav = { geo: [], clear: () => true, route: () => ({ path: [] }) } as unknown as DungeonNavigation

function encounter(scene: Game, monster: string, attacks = bossPlan({ theme: "dark-dungeon", size: "small", seed: 1, floor: 2 }).attacks) {
    const king = MonsterRegistry.create(monster, scene)
    scene.enemyTeam.add(king)
    king.refreshStats()
    king.setPosition(0, 0)
    const bind = vi.fn()
    const pattern = bossPattern({ version: 1, monster, attacks, primaryAttack: attacks[1], title: "" })
    const group = new AdventureBossGroup(scene, king, new AdventureEncounter("king", "host"), nav, pattern, bind, true)
    group.center = { x: 0, y: 0 }
    group.begin()
    return { king, group, bind }
}

describe("linhagem do Slime", () => {
    it("adota as metades, soma a vida, transfere a rotação e vence só na última morte", () => {
        const { scene, hero, advance } = arena()
        const { king, group } = encounter(scene, "slime")
        const defeated = vi.fn()
        group.onDefeated = defeated
        expect(group.boss).toBeInstanceOf(AdventureBoss)
        const max = king.maxHealth
        king.health = king.maxHealth * slimeSplitHealthThreshold + 1
        king.takeDamage(2, hero, "true")
        advance(10_000)
        const halves = group.lineage
        expect(halves).toHaveLength(2)
        const [, half] = halves
        expect(group.idOf(half)).toBe("king:slime:1")
        expect(half.id).toBe("king:slime:1")
        expect(half.control).toBeInstanceOf(AdventureBoss)
        expect((half.control as AdventureBoss).rotation).toBe(group.rotation)
        expect(group.vitality().health).toBeCloseTo(king.health + half.health)
        expect(group.vitality().max).toBeGreaterThanOrEqual(max)
        expect(group.rotation.carrier).toBe(king)
        group.rotation.index = 3
        group.rotation.enraged = true
        king.takeDamage(king.health * 10, hero, "true")
        expect(king.active).toBe(false)
        expect(group.final(king)).toBe(false)
        expect(defeated).not.toHaveBeenCalled()
        expect(group.alive()).toBe(true)
        expect(group.rotation.carrier).toBe(half)
        expect(group.rotation.index).toBe(3)
        expect(group.rotation.enraged).toBe(true)
        // Only the carrier's controller prepares a strike.
        expect((king.control as AdventureBoss).carrier).toBe(false)
        expect((half.control as AdventureBoss).carrier).toBe(true)
        half.takeDamage(half.health * 10, hero, "true")
        expect(group.final(half)).toBe(true)
        expect(defeated).toHaveBeenCalledOnce()
        expect(group.snapshot().carrier).toBe("king:slime:1")
    })
    it("restaura metades e portador salvos sem nova divisão", () => {
        const { scene } = arena()
        const { group, king } = encounter(scene, "slime")
        group.restore(
            [{ id: "king:slime:2", name: "slime", x: 30, y: 10, lineage: { generation: 1, scale: king.baseScale / 2, maxHealth: 40 } }],
            { carrier: "king:slime:2", max: king.maxHealth + 40, serial: 2 },
        )
        const half = group.lineage[1] as Slime
        expect(half.id).toBe("king:slime:2")
        expect(half.isClone).toBe(true)
        expect(half.splitGeneration).toBe(1)
        expect(half.maxHealth).toBe(40)
        expect(group.rotation.carrier).toBe(half)
        expect(group.snapshot()).toEqual({ carrier: "king:slime:2", max: king.maxHealth + 40, serial: 2 })
    })
})

describe("invocações do Necromante", () => {
    it("lutam pelo time inimigo, não contam para a vitória e somem com o mestre", () => {
        const { scene, hero } = arena()
        const { king, group } = encounter(scene, "skeleton_necromancer")
        const summon = MonsterRegistry.create("skeleton", scene)
        summon.master = king
        scene.enemyTeam.minions.add(summon)
        summon.reset()
        const left = vi.fn()
        group.onLeave = left
        group.adopt(summon)
        expect(group.idOf(summon)).toBe("king:summon:1")
        expect(summon.control).toBeInstanceOf(AdventureBoss)
        expect((summon.control as AdventureBoss).carrier).toBe(false)
        expect(summon.getEnemyTeam()).toBe(scene.playerTeam)
        expect(group.lineage).not.toContain(summon)
        summon.takeDamage(summon.health * 10, hero, "true")
        expect(group.alive()).toBe(true)
        const second = MonsterRegistry.create("skeleton", scene)
        second.master = king
        scene.enemyTeam.minions.add(second)
        second.reset()
        group.adopt(second)
        const destroy = vi.spyOn(second, "destroy")
        king.takeDamage(king.health * 10, hero, "true")
        expect(left).toHaveBeenCalledWith(second)
        expect(destroy).toHaveBeenCalledOnce()
        expect(group.minions).toHaveLength(0)
    })
})

describe("controle declarado pelo golpe", () => {
    it.each([
        ["crystal-prison", "ancient_ent", "freeze"],
        ["entangle", "skeleton_king", "root"],
    ] as const)("%s aplica o próprio controle mesmo lançado por %s", (id, monster, kind) => {
        const { scene, hero } = arena()
        const { king, bind } = encounter(scene, monster, ["royal-strike", id])
        const boss = king.control as AdventureBoss
        boss.resume({ index: 1, enraged: false, cooldown: 0, strike: undefined })
        hero.setPosition(20, 0)
        boss.tick(1, [hero])
        const s = boss.strike!
        expect(s.name).toBe(bossEntry(id).attack.name)
        boss.tick(s.duration, [hero])
        expect(bind).toHaveBeenCalledWith(king, hero, kind)
    })
})

describe("promoção", () => {
    const originals = Object.values(dungeons).map((d) => d.boss as string)
    const reference = bossReference(originals.map((n) => MonsterRegistry.definition(n).profile))
    it.each([...monsterNames])("%s: atributos válidos, alcance e recurso preservados", (name) => {
        const profile = MonsterRegistry.definition(name).profile
        const promoted = promoteBoss(name, profile, reference, originals.includes(name))
        for (const v of Object.values(promoted)) expect(Number.isFinite(v) && v > 0).toBe(true)
        if (originals.includes(name)) expect(promoted.baseMaxHealth).toBe(profile.baseMaxHealth)
        else expect(promoted.baseMaxHealth).toBeGreaterThan(profile.baseMaxHealth)
        const { scene } = arena()
        const u = MonsterRegistry.create(name, scene) as Creature
        expect(u.name).toBe(name)
        const range = u.baseAttackRange,
            mana = u.baseMaxMana
        Object.assign(u, promoted)
        scaleEnemy(u, 3, 1, 0, true, promoted)
        expect(u.baseAttackRange).toBe(range)
        expect(u.baseMaxMana).toBe(mana)
    })
    it("mantém a ordem natural entre espécies frágeis e resistentes", () => {
        const hp = (n: string) => promoteBoss(n, MonsterRegistry.definition(n).profile, reference, false).baseMaxHealth
        const raw = (n: string) => MonsterRegistry.definition(n).profile.baseMaxHealth
        // Lineage species (the Slime) trade a single body's health for the halves they spawn.
        const commons = monsterNames.filter((n) => !originals.includes(n) && !(n in bossPromotion.lineage)).sort((a, b) => raw(a) - raw(b))
        for (let i = 1; i < commons.length; i++) expect(hp(commons[i])).toBeGreaterThanOrEqual(hp(commons[i - 1]))
    })
})

describe("habilidade nativa", () => {
    it("espécies comuns conjuram a própria habilidade; chefes originais só seguem a rotação", () => {
        const { scene, hero } = arena()
        hero.setPosition(10, 0)
        const common = encounter(scene, "armored_skeleton").king.control as AdventureBoss
        const king = MonsterRegistry.create("skeleton_king", scene)
        scene.enemyTeam.add(king)
        const original = new AdventureBoss(king, new AdventureEncounter("king", "host"), [])
        for (const c of [common, original]) {
            c.unit.target = hero
            c.unit.mana = c.unit.maxMana
        }
        expect(original.canCast()).toBe(false)
        expect(common.canCast()).toBe(true)
        // A prepared rotation strike holds the native cast until it lands.
        common.rotation.strike = { kind: 0, origin: hero, points: [hero], angle: 0, radius: 1, length: 0, duration: 1, remaining: 1 }
        expect(common.canCast()).toBe(false)
    })
})
