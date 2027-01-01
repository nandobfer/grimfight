import { afterEach, describe, expect, it, vi } from "vitest"
const runtime = await vi.hoisted(async () => {
    const { createPhaserRuntimeStub } = await import("../support/phaserRuntimeStub")
    return Object.assign(globalThis, { Phaser: createPhaserRuntimeStub() }).Phaser
})
vi.mock(
    "phaser",
    () =>
        new Proxy(
            { __esModule: true },
            { get: (o, k) => (k === "default" ? runtime : k in o ? Reflect.get(o, k) : Reflect.get(runtime, k)), has: () => true },
        ),
)
import "../support/creatureWorld"
import "../../src/game/creature/CharacterRegistry"
import { MonsterRegistry } from "../../src/game/creature/monsters/MonsterRegistry"
import { SkeletonCryomancer } from "../../src/game/creature/monsters/SkeletonCryomancer"
import { IceShard } from "../../src/game/objects/Projectile/IceShard"
import { generate, world, type Config } from "../../src/game/systems/Adventure/Dungeon/DungeonGenerator"
import { economyLayout } from "../../src/game/systems/Adventure/Dungeon/DungeonEconomyLayout"
import { DungeonVisibility } from "../../src/game/systems/Adventure/Dungeon/DungeonVisibility"
import { dungeons } from "../../src/game/systems/Adventure/Dungeon/DungeonThemeRegistry"
import { AdventureEconomy } from "../../src/game/systems/Adventure/Economy/AdventureEconomy"
import { AdventureLoot } from "../../src/game/systems/Adventure/Economy/AdventureLoot"
import { bossPlan } from "../../src/game/systems/Adventure/Expedition/AdventureBossPlan"
import { AdventureExperience } from "../../src/game/systems/Adventure/Expedition/AdventureExperience"
import { AdventureFloorSnapshot } from "../../src/game/systems/Adventure/Expedition/AdventureFloorSnapshot"
import { AdventurePersistence, AdventureRoster, upgradeLegacy } from "../../src/game/systems/Adventure/Expedition/AdventurePersistence"
import { cryomancerBlizzard } from "../../src/game/systems/MonsterAttacks/CryomancerBlizzardBalance"
import { EventBus } from "../../src/game/tools/EventBus"
import { adventureRoom, ROW } from "../support/adventureCryomancerRoom"
import { Bolor } from "../../src/game/creature/classes/Bolor"
import { Abel } from "../../src/game/creature/classes/Abel"
import { INTERVAL_MS, STACK_PERCENT } from "../../src/game/systems/Items/completed/Archangelstaff"
import { AdventureEquipment, projectStats } from "../../src/game/systems/Adventure/Economy/AdventureEquipment"
import { AdventureHealthPotion } from "../../src/game/systems/Adventure/Economy/AdventureHealthPotion"
import { installAnimationClock } from "../support/phaserAnimationClock"
import type { FakeAnimationManager } from "../support/fakeAnimationManager"

afterEach(() => {
    EventBus.emit("gamestate", "idle")
    vi.restoreAllMocks()
})

/**
 * A frozen-cathedral floor whose only encounter is one Cryomancer, written and read back through the
 * real checkpoint path: `AdventureFloorSnapshot.save` → `AdventurePersistence.write`/`read` (legacy
 * upgrade and validation included) → `AdventureFloorSnapshot.resume` and `resumeActions`.
 */
function checkpointFloor(guest = false, role?: "hero" | "npc", equipped: {id: string; key: string}[] = []) {
    const catalog = {
        components: () => ["bow"],
        completed: () => equipped.length ? ["armor", "archangelstaff"] : ["armor"],
        artifacts: () => equipped.filter(i => i.key !== "archangelstaff").map(i => i.key),
        combinationResultFor: () => null,
    }
    let seed = 1
    while (generate({ theme: "frozen-cathedral", size: "small", floor: 1, seed }).treasure) seed++
    const config: Config = { theme: "frozen-cathedral", size: "small", floor: 1, seed }
    const map = generate(config)
    const layout = economyLayout(map, config)
    const hall = map.rooms.find((r) => r.role === "sala" && map.free(r.x + 2, r.y))!
    const origin = world(hall)
    const heroAt = world({ x: hall.x + 2, y: hall.y })
    const id = `${hall.id}:0`
    const plan = bossPlan(config)
    const plans = [{ room: hall.id, zone: 0, cost: 1, members: [{ name: "skeleton_cryomancer", origin, patrol: [origin], seed: 1, id }] }]
    let raw: string | null = null
    const store = {
        getItem: () => raw,
        setItem: (_: string, value: string) => void (raw = value),
        removeItem: () => void (raw = null),
    }
    vi.stubGlobal("localStorage", store)
    const db = new AdventurePersistence(catalog, store)
    const roster = new AdventureRoster()
    roster.seat("maximus")
    if (guest) roster.seat("bolor")
    if (role === "hero") roster.seat("abel").wallet.equipped = equipped
    db.write(undefined, roster.snapshot(config, []))
    roster.saved = db.read()
    const economy = new AdventureEconomy(new AdventureLoot(config, catalog), new Map(layout.chests.map((c) => [c.id, c.source])), ["maximus"])
    /** One scene of the floor: the room, its Cryomancer and the checkpoint over them. */
    const open = (withGuest = guest) => {
        const room = adventureRoom({ map })
        const { unit, agent } = room.cryomancer(origin.x, origin.y, id)
        const king = MonsterRegistry.create(plan.monster, room.scene)
        king.setPosition(world(map.room("chefe")).x, world(map.room("chefe")).y)
        king.setActive(false)
        const shots: IceShard[] = []
        Object.assign(room.scene, {
            projectiles: { getChildren: () => shots.filter((s) => s.active), add: (s: IceShard) => shots.push(s), remove: () => {} },
        })
        const bolor = withGuest ? new Bolor(room.scene, "guest") : undefined
        if (bolor) {
            Object.assign(room.scene.playerTeam, { activeTraits: [], contains: (u: unknown) => u === room.hero || u === bolor })
            bolor.team = room.scene.playerTeam
            bolor.refreshStats()
            bolor.teleportTo(heroAt.x, heroAt.y)
        }
        const abel = role ? new Abel(room.scene, "abel") : undefined
        if (abel) {
            Object.assign(room.scene.playerTeam, { activeTraits: [], contains: () => true, damageChart: {plotHealing: vi.fn()} })
            abel.team = room.scene.playerTeam
            abel.refreshStats()
            abel.teleportTo(heroAt.x, heroAt.y)
        }
        const human = role === "hero" ? abel : bolor
        const party = {
            humans: human ? [{ seat: human.name, unit: human, encounter: { playerId: "guest" } }] : [],
            people: [],
            npc: new Map(role === "npc" ? [[1, {unit:abel,gear:{equipped:[]}}]] : []),
            experience: new AdventureExperience({ level: 1, xp: 0, total: 0 }),
            flushExperience: () => {},
            snapshot: () => ({ members: role === "npc" ? [{serial:1,name:"abel",owner:"maximus",level:1,xp:0,total:0}] : [] }),
            selection: () => ({ revision: 1, serial: role === "npc" ? 1 : 0, roll: 0 }),
            resumeSelection: () => {},
        }
        const flow = {
            phase: "explore",
            ruler: king,
            plan,
            group: { extras: () => [], restore: () => {}, replayMinions: () => {}, minionState: () => undefined, lineageState: () => undefined },
            snapshot: () => ({ phase: "explore", channels: [], revision: 0, boss: { index: 0, enraged: false, cooldown: 100 } }),
            resume: () => {},
        }
        const authority = { players: new Map(human ? [["guest", roster.seat(role ? "abel" : "bolor").wallet]] : []), snapshot: () => economy.snapshot(), loot: { catalog }, goldRemainder: 0 }
        const gear = new AdventureEquipment(economy.loot)
        if (abel && equipped.length) gear.sync(abel, roster.seat("abel").wallet.equipped)
        const floor = new AdventureFloorSnapshot(
            config,
            { formation: party, roster, authority, layout, gear: equipped.length ? gear : { consumed: [], rebuild: () => {} } } as never,
            new DungeonVisibility(room.geo),
            [room.group],
            flow as never,
            plans,
        )
        return { room, unit, agent, floor, shots, bolor, abel, economy }
    }
    /** Reads the checkpoint as the next session would, then restores the floor in its two phases. */
    const reload = (withGuest = false) => {
        const saved = new AdventurePersistence(catalog, store).read()!
        roster.saved = saved
        const next = open(withGuest)
        next.room.hero.setPosition(heroAt.x, heroAt.y)
        next.floor.resume(saved.floor!, () => {})
        return { ...next, saved, restoreActions: () => next.floor.resumeActions(saved.floor!) }
    }
    const edit = (change: (save: Record<string, any>) => void) => {
        const save = JSON.parse(raw!)
        change(save)
        raw = JSON.stringify(save)
    }
    return { open, reload, edit, heroAt, id }
}

/** A Cryomancer in the middle of its Nevasca, then the state the floor checkpoint would keep. */
function midNevasca(elapsed: number) {
    const room = adventureRoom()
    const { unit, agent } = room.cryomancer(300)
    room.newFloor(unit)
    room.hero.setPosition(450, ROW)
    room.step()
    room.advance(elapsed)
    expect(agent.warning).toBeDefined()
    return { saved: agent.snapshot(room.clock.nowMs), mana: unit.mana, frozenBefore: room.hero.frozen }
}

describe("Checkpoint do andar com o Criomante", () => {
    afterEach(() => vi.unstubAllGlobals())

    it.each([false, true])("mantém AP e escudo da poção de Abel ao atacar antes ou depois do pulso do cajado, Lich Bane=%s", lichBane => {
        const equipped = [{id:"i1", key:"flickerblade"}, {id:"i2", key:"archangelstaff"}]
        if (lichBane) equipped.push({id:"i3", key:"lichbane"})
        function simulate(attackFirst: boolean) {
            const fixture = checkpointFloor(false, "hero", equipped)
            const live = fixture.open(), u = live.abel!
            u.adventureCombat!.contact(live.unit)
            if (attackFirst) u.emit("afterAttack", live.unit)
            const beforePulse = u.abilityPower
            u.emit("adventure-combat-time", INTERVAL_MS)
            expect(u.abilityPower - beforePulse).toBeCloseTo(u.baseAbilityPower * STACK_PERCENT / 100, 8)
            if (!attackFirst) u.emit("afterAttack", live.unit)
            const ap = u.abilityPower
            const shield = u.shieldGrant(AdventureHealthPotion.dose(u))
            live.floor.save()
            const next = fixture.reload()
            next.restoreActions()
            for (const actor of [next.abel!, u]) {
                const hits = Object.fromEntries([...actor.items].map(i => [i.id, i.expedition!.hits]))
                expect(hits).toEqual(lichBane ? {i1:1, i2:1, i3:0} : {i1:1, i2:1})
                expect(actor.health).toBe(u.health)
                expect(actor.abilityPower).toBeCloseTo(ap, 8)
                expect(projectStats(actor, equipped, hits).abilityPower).toBeCloseTo(ap, 8)
                expect(actor.shieldGrant(AdventureHealthPotion.dose(actor))).toBeCloseTo(shield, 8)
                const previous = actor.shield
                expect(AdventureHealthPotion.consume(actor)).toBe("")
                expect(actor.shield - previous).toBeCloseTo(shield, 8)
            }
            return ap
        }
        expect(simulate(true)).toBeCloseTo(simulate(false), 8)
    })

    it.each(["hero","npc"] as const)("grava, valida e retoma Penitência de Abel (%s)", role => {
        const fixture = checkpointFloor(false,role)
        const clock = (u: Abel) => installAnimationClock(u,
            [...(u.scene.anims as unknown as FakeAnimationManager).animations.values()].map(a=>({key:a.key,frames:a.frames.length})))
        const live = fixture.open(), u = live.abel!
        const animation = clock(u)
        u.castAbility()
        animation.step(197)
        const pose = u.penancePose()
        expect(pose?.frame).toBeGreaterThan(0)
        expect(u.shield).toBeGreaterThan(0)
        live.floor.save()
        const next = fixture.reload(), copy = next.abel!
        const resumed = clock(copy)
        const actor = next.saved.floor!.actors.find(a=>a.id===(role==="npc"?"npc:1":"abel"))
        expect(actor?.actions.penance).toEqual(pose)
        next.restoreActions()
        expect(copy.penancePose()).toEqual(pose)
        for(let i=0;i<40;i++){
            animation.step(16)
            resumed.step(16)
            expect(copy.casting).toBe(u.casting)
        }
        expect(copy.casting).toBe(false)
        expect([copy.health,copy.shield,copy.empowered]).toEqual([u.health,u.shield,true])
    })

    it.each([
        { elapsed: 0, freeze: false },
        { elapsed: 193, freeze: false },
        { elapsed: 193, freeze: true },
    ])("retoma a Colheita após $elapsed ms (congelamento: $freeze) e libera movimento, ataque e mana no mesmo instante", async ({ elapsed, freeze }) => {
        await import("../../src/game/scenes/Game")
        const { AdventureController } = await import("../../src/game/systems/Adventure/AdventureController")
        const floor = checkpointFloor(true)
        const prepare = ({ room, bolor, unit }: ReturnType<typeof floor.open>) => {
            const u = bolor!
            const manager = room.scene.anims as unknown as FakeAnimationManager
            const clock = installAnimationClock(u, [...manager.animations.values()].map(a => ({ key: a.key, frames: a.frames.length })))
            const ctrl = new AdventureController(u, room.encounter, [])
            u.control = ctrl
            room.encounter.submit({ encounterId: "a", playerId: "p", sequence: 1, aimX: -1, aimY: 0, moveX: -1, moveY: 0 })
            ctrl.prepare({ x: 0, y: 0, width: 10000, height: 10000 }, "bolor")
            const step = (ms: number) => {
                room.clock.advance(ms)
                clock.step(ms)
                u.update(room.clock.nowMs, ms)
            }
            return { u, unit, clock, step }
        }
        const initial = floor.open()
        const live = prepare(initial)
        live.u.teleportTo(live.unit.x + 30, live.unit.y)
        live.u.health /= 2
        const before = [live.u.health, live.unit.health]
        if (freeze) {
            // Nevasca targets the leader. Bolor shares the impact circle.
            initial.room.hero.setPosition(live.u.x, live.u.y)
            Object.assign(initial.room.scene.playerTeam, { getChildren: () => [initial.room.hero, live.u] })
            initial.room.newFloor(live.unit)
            initial.room.step()
            expect(live.unit.blizzard.active).toBe(true)
            live.u.landAttack()
            initial.room.step(live.unit.blizzard.warning!.remaining - elapsed)
        }
        live.u.gainMana(live.u.maxMana)
        while (!live.u.casting && live.clock.now < 3000) live.step(16)
        expect(live.u.casting).toBe(true)
        // In the frozen case room.step below advances combat time for both actors.
        if (freeze) live.clock.step(elapsed)
        else if (elapsed) live.step(elapsed)
        expect(live.u.health).toBeGreaterThan(before[0])
        expect(live.unit.health).toBeLessThan(before[1])
        if (freeze) {
            const healed = live.u.health
            initial.room.step(elapsed)
            expect(live.u.health).toBeLessThan(healed)
            expect(live.u.frozen).toBe(true)
            live.step(16)
        }
        const health = [live.u.health, live.unit.health]
        initial.floor.save()
        const next = floor.reload(true)
        const resumed = prepare(next)
        const cast = vi.fn()
        resumed.u.on("cast", cast)
        next.restoreActions()
        expect(resumed.u.casting).toBe(true)
        if (elapsed) expect(live.clock.state.currentFrame!.index).toBeGreaterThan(1)
        else expect(live.clock.state.currentFrame!.index).toBe(1)
        if (freeze) {
            const frame = live.clock.state.currentFrame!.index
            const actions = next.saved.floor!.actors.find(a => a.id === "bolor")!.actions
            expect(actions.freezes).toHaveLength(1)
            const [{ remaining, user }] = actions.freezes
            expect(user).toBe(floor.id)
            expect(remaining).toBeGreaterThan(1)
            for (const run of [live, resumed]) {
                run.step(remaining - 1)
                expect(run.u.frozen).toBe(true)
                expect(run.clock.state.currentAnim?.key).toContain("-casting-")
                expect(run.clock.state.currentFrame?.index).toBe(frame)
                expect([run.u.casting, run.u.moving, run.u.attacking, run.u.mana]).toEqual([true, false, false, 0])
                run.step(1)
                expect(run.u.frozen).toBe(false)
                expect(run.u.casting).toBe(false)
                expect(run.clock.state.currentAnim?.key).toContain("-idle-")
                run.step(1)
            }
        }
        for (let ms = 0; live.u.casting && ms < 1000; ms++) {
            expect(resumed.clock.state.currentAnim?.key).toBe(live.clock.state.currentAnim?.key)
            expect(resumed.clock.state.currentFrame?.index).toBe(live.clock.state.currentFrame?.index)
            for (const run of [live, resumed]) {
                expect([run.u.moving, run.u.attacking, run.u.mana]).toEqual([false, false, 0])
                run.step(1)
            }
            expect(resumed.u.casting).toBe(live.u.casting)
        }
        expect(cast).not.toHaveBeenCalled()
        for (const run of [live, resumed]) {
            expect([run.u.health, run.unit.health]).toEqual(health)
            expect(run.u.casting).toBe(false)
            expect(run.u.moving).toBe(true)
            expect(run.u.attacking).toBe(true)
            expect(run.u.mana).toBeGreaterThan(0)
            for (let i = 0; i < 100 && run.unit.health === health[1]; i++) run.step(16)
            expect(run.unit.health).toBeLessThan(health[1])
        }
    })

    it("salva sem o convidado Bolor depois que o anfitrião elimina o hospedeiro", () => {
        const checkpoint = checkpointFloor(true)
        const first = checkpoint.open()
        first.bolor!.target = first.unit
        first.bolor!.landAttack()
        first.floor.save()
        const solo = checkpoint.reload()
        solo.restoreActions()
        const spores = (s: typeof solo.saved) => s.floor!.actors.find(a => a.id === "bolor")!.actions.spores
        expect(spores(solo.saved)).toEqual([{ target: checkpoint.id, count: 1 }])
        solo.floor.save()
        const resumed = checkpoint.reload()
        expect(spores(resumed.saved)).toEqual(spores(solo.saved))
        Object.assign(resumed.room.scene.enemyTeam, { emit: vi.fn(), isWiped: () => false })
        resumed.unit.once("died", () => resumed.economy.reward("common", checkpoint.id, {
            position: resumed.unit, place: p => p, near: () => true,
        }))
        resumed.unit.takeDamage(resumed.unit.health + resumed.unit.shield + 1, resumed.room.hero, "true")
        expect(resumed.unit.active).toBe(false)
        resumed.floor.save()
        const last = checkpoint.reload()
        expect(last.unit.active).toBe(false)
        expect(spores(last.saved)).toEqual([])
    })

    it("grava e relê a mana parcial sem encher a barra", () => {
        const floor = checkpointFloor()
        const first = floor.open()
        first.room.hero.setPosition(floor.heroAt.x, floor.heroAt.y)
        first.room.newFloor(first.unit)
        // The opening cast, then regeneration in combat until the bar is partly filled again.
        first.room.step()
        expect(first.unit.blizzard.active).toBe(true)
        first.room.advance(cryomancerBlizzard.warning + 500)
        expect(first.unit.blizzard.active).toBe(false)
        const mana = first.unit.mana
        expect(mana).toBeGreaterThan(0)
        expect(mana).toBeLessThan(first.unit.maxMana)
        first.floor.save()
        const next = floor.reload()
        expect(next.saved.floor!.actors.find((a) => a.id === floor.id)!.mana).toBe(mana)
        expect(next.unit.mana).toBe(mana)
        next.restoreActions()
        expect(next.unit.mana).toBe(mana)
        expect(next.unit.blizzard.active).toBe(false)
    })

    it("retoma o aviso gravado com o tempo restante, sem gastar mana nem anunciar de novo", () => {
        const floor = checkpointFloor()
        const first = floor.open()
        first.room.hero.setPosition(floor.heroAt.x, floor.heroAt.y)
        first.room.newFloor(first.unit)
        first.room.step()
        expect(first.agent.warning).toBeDefined()
        first.room.advance(400)
        const warning = structuredClone(first.agent.warning!)
        first.floor.save()
        const next = floor.reload()
        expect(next.unit.mana).toBe(0)
        const casts = next.room.casts(next.unit)
        const hits = next.room.nevasca(next.room.hero)
        next.restoreActions()
        expect(next.unit.blizzard.active).toBe(true)
        expect(next.agent.warning?.points).toEqual(warning.points)
        expect(next.agent.warning?.remaining).toBe(warning.remaining)
        expect(next.unit.mana).toBe(0)
        next.room.advance(warning.remaining - 48)
        expect(hits()).toHaveLength(0)
        next.room.advance(96)
        expect(hits()).toHaveLength(1)
        expect(casts).toHaveLength(0)
        expect(next.room.hero.frozen).toBe(true)
    })

    it("lê um checkpoint legado com Frost Barrage e recarga: descarta os fragmentos e relança o IceShard básico", () => {
        const floor = checkpointFloor()
        const first = floor.open()
        first.unit.mana = 37
        first.floor.save()
        const { x, y } = first.unit
        floor.edit((save) => {
            save.floor.shots.push(
                { owner: floor.id, x, y, angle: 0, kind: "barrage", remaining: 120 },
                { owner: floor.id, x, y, angle: 0, kind: "ice" },
            )
            save.floor.actors.find((a: { id: string }) => a.id === floor.id).ai.cooldown = 60_000
        })
        const fire = vi.spyOn(IceShard.prototype, "fireAtAngle")
        const next = floor.reload()
        expect(next.saved.floor!.shots.map((s) => s.kind)).toEqual(["ice"])
        expect(next.unit.mana).toBe(37)
        next.restoreActions()
        expect(fire).toHaveBeenCalledTimes(1)
        expect(fire.mock.contexts[0]).toBeInstanceOf(IceShard)
        expect((fire.mock.contexts[0] as IceShard).owner).toBe(next.unit)
        expect(next.unit).toBeInstanceOf(SkeletonCryomancer)
        // The legacy cooldown does not hold the bar: it fills by regeneration in combat and casts.
        next.room.hero.setPosition(floor.heroAt.x, floor.heroAt.y)
        const casts = next.room.casts(next.unit)
        next.room.advance(4000)
        expect(casts.length).toBeGreaterThanOrEqual(1)
    })
})

describe("Retomada da Nevasca do Criomante", () => {
    it("volta o mesmo círculo com o tempo restante, sem gastar mana nem anunciar de novo, e acerta uma vez", () => {
        const { saved, mana } = midNevasca(400)
        const remaining = saved.warning!.remaining
        expect(remaining).toBeGreaterThan(0)
        expect(remaining).toBeLessThan(cryomancerBlizzard.warning)

        const room = adventureRoom()
        const { unit, agent } = room.cryomancer(300)
        room.hero.setPosition(450, ROW)
        unit.mana = mana
        agent.resume(saved, room.clock.nowMs)
        // Restored before the actions phase: nothing is drawn or resolved yet.
        expect(unit.blizzard.active).toBe(false)
        agent.resumeActions()
        const casts = room.casts(unit)
        const hits = room.nevasca(room.hero)
        expect(unit.blizzard.active).toBe(true)
        expect(unit.casting).toBe(true)
        expect(agent.warning?.points).toEqual(saved.warning!.points)
        expect(agent.warning?.angle).toBe(saved.warning!.angle)
        expect(agent.warning?.remaining).toBe(remaining)
        expect(unit.mana).toBe(mana)

        room.advance(remaining - 48)
        expect(hits()).toHaveLength(0)
        room.advance(96)
        expect(hits()).toHaveLength(1)
        expect(casts).toHaveLength(0)
        expect(agent.warning).toBeUndefined()
        room.advance(500)
        expect(hits()).toHaveLength(1)
    })

    it("mantém a mana gravada, zerada ou parcial, e ignora o recarregamento legado", () => {
        for (const mana of [0, 37]) {
            const room = adventureRoom()
            const { unit, agent } = room.cryomancer(300)
            room.hero.setPosition(450, ROW)
            unit.mana = mana
            agent.resume({ ...agent.snapshot(room.clock.nowMs), cooldown: 60_000, warning: undefined }, room.clock.nowMs)
            agent.resumeActions()
            const casts = room.casts(unit)
            room.step()
            expect(unit.mana).toBeGreaterThanOrEqual(mana)
            expect(unit.mana).toBeLessThan(unit.maxMana)
            expect(casts).toHaveLength(0)
            // The legacy cooldown does not hold the bar: it fills by regeneration and the cast goes out.
            room.advance(4000)
            expect(casts.length).toBeGreaterThanOrEqual(1)
        }
    })

    it("save depois do impacto não repete dano nem congelamento", () => {
        const room = adventureRoom()
        const { unit, agent } = room.cryomancer(300)
        room.newFloor(unit)
        room.hero.setPosition(450, ROW)
        room.step()
        room.advance(cryomancerBlizzard.warning + 48)
        const saved = agent.snapshot(room.clock.nowMs)
        expect(saved.warning).toBeUndefined()

        const next = adventureRoom()
        const copy = next.cryomancer(300)
        next.hero.setPosition(450, ROW)
        copy.unit.mana = unit.mana
        const hits = next.nevasca(next.hero)
        copy.agent.resume(saved, next.clock.nowMs)
        copy.agent.resumeActions()
        next.advance(cryomancerBlizzard.warning)
        expect(hits()).toHaveLength(0)
    })

    it("um Criomante congelado no save não retoma a Nevasca", () => {
        const { saved } = midNevasca(200)
        const room = adventureRoom()
        const { unit, agent } = room.cryomancer(300)
        Object.assign(unit, { frozen: true })
        agent.resume(saved, room.clock.nowMs)
        agent.resumeActions()
        expect(unit.blizzard.active).toBe(false)
    })

    it("descarta fragmentos legados da Frost Barrage e preserva os básicos", () => {
        const save = {
            floor: {
                shots: [
                    { kind: "barrage", owner: 1, x: 1, y: 2, angle: 0, remaining: 100 },
                    { kind: "ice", owner: 1, x: 3, y: 4, angle: 0 },
                    { kind: "deathbolt", owner: 2, x: 5, y: 6, angle: 0 },
                ],
            },
        }
        expect(upgradeLegacy(save).floor.shots.map((s) => s.kind)).toEqual(["ice", "deathbolt"])
        expect(upgradeLegacy({ ended: true })).toEqual({ ended: true })
        expect(upgradeLegacy(null)).toBeNull()
    })
})
