import { describe, expect, it, onTestFinished, vi } from "vitest"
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
import { adventure } from "../support/cassioArena"
import * as damageNumbers from "../../src/game/ui/DamageNumbers"
import { rites } from "../../src/game/creature/classes/LastRites"
import { restoreRanged } from "../../src/game/systems/Adventure/Expedition/AdventureA09Snapshot"
import { CreatureGroup } from "../../src/game/creature/CreatureGroup"
import { EnemyTeam } from "../../src/game/creature/monsters/EnemyTeam"
import { MonsterRegistry } from "../../src/game/creature/monsters/MonsterRegistry"
import { skeletonSummons } from "../../src/game/creature/monsters/MonsterRoster"
import { Skeleton } from "../../src/game/creature/monsters/Skeleton"
import { Lich } from "../../src/game/creature/monsters/Lich"
import type { SkeletonCryomancer } from "../../src/game/creature/monsters/SkeletonCryomancer"
import type { SkeletonPyromancer } from "../../src/game/creature/monsters/SkeletonPyromancer"
import { Slime, slimeSplitHealthThreshold } from "../../src/game/creature/monsters/Slime"
import type { Creature } from "../../src/game/creature/Creature"
import type { Game } from "../../src/game/scenes/Game"
import { AdventureEncounter } from "../../src/game/systems/Adventure/AdventureEncounter"
import {AdventureCompanion} from '../../src/game/systems/Adventure/Party/AdventureCompanion'
import {AdventureCombatState} from '../../src/game/systems/Adventure/AdventureCombatState'
import {guardsRaised,reinforcementLimits} from '../../src/game/systems/MonsterAttacks/EnemyGuards'
import { AdventureSpeciesAbility } from '../../src/game/systems/Adventure/AdventureSpeciesAbility'
import { hit } from '../../src/game/systems/MonsterAttacks/StrikeGeometry'
import { bodiesOverlap, placedBody } from '../../src/game/systems/MonsterAttacks/TowerStrikePlacement'
import { AdventureEconomy } from "../../src/game/systems/Adventure/Economy/AdventureEconomy"
import { AdventureLoot } from "../../src/game/systems/Adventure/Economy/AdventureLoot"
import { generate, world } from "../../src/game/systems/Adventure/Dungeon/DungeonGenerator"
import { economyLayout } from "../../src/game/systems/Adventure/Dungeon/DungeonEconomyLayout"
import { DungeonGeometry } from "../../src/game/systems/Adventure/Dungeon/DungeonGeometry"
import type { DungeonNavigation } from "../../src/game/systems/Adventure/Dungeon/DungeonNavigation"
import { DungeonVisibility } from "../../src/game/systems/Adventure/Dungeon/DungeonVisibility"
import { AdventureBoss } from "../../src/game/systems/Adventure/Expedition/AdventureBoss"
import { bossBalance } from "../../src/game/systems/Adventure/Expedition/AdventureBalance"
import { AdventureBossGroup } from "../../src/game/systems/Adventure/Expedition/AdventureBossGroup"
import { bossTitle } from "../../src/game/systems/Adventure/Expedition/AdventureBossNames"
import { bossPattern, bossPlan, type AdventureBossPlan } from "../../src/game/systems/Adventure/Expedition/AdventureBossPlan"
import { AdventureFloorSnapshot } from "../../src/game/systems/Adventure/Expedition/AdventureFloorSnapshot"
import type { FloorState } from "../../src/game/systems/Adventure/Expedition/AdventureFloorState"
import { AdventurePersistence, AdventureRoster } from "../../src/game/systems/Adventure/Expedition/AdventurePersistence"
import { AdventureExperience } from "../../src/game/systems/Adventure/Expedition/AdventureExperience"
import { CombatClock } from "../../src/game/systems/CombatClock"
import { AdventureWarningRelay } from "../../src/game/systems/Adventure/Expedition/AdventureWarningRelay"
import type { Strike } from "../../src/game/systems/Adventure/Expedition/AdventureStrike"
import {Serginho} from '../../src/game/creature/classes/Serginho'
import {capture} from '../../src/game/creature/classes/serginho/ShadowBinding'

const config = { theme: "dark-dungeon", size: "small", seed: 4, floor: 2 } as const
const catalog = { components: () => ["bow"], completed: () => ["armor"], combinationResultFor: () => null }
const nav = { geo: [], clear: () => true, route: () => ({ path: [] }) } as unknown as DungeonNavigation
const map = generate(config)
const center = world(map.room("chefe"))

function planFor(monster: string): AdventureBossPlan {
    const base = bossPlan(config)
    return { ...base, monster, title: bossTitle(monster, base.primaryAttack) }
}

function arena() {
    const { scene } = createCreatureScene({
        state: "fighting",
        floor: config.floor,
        combatClock: new CombatClock(),
        perRoundFx: permissive({ add() {} }),
        time: permissive({ timeScale: 1, delayedCall: () => ({ remove() {} }) }),
        onHitFx() {},
        projectiles: { getChildren: () => [] },
    })
    const playerTeam = new CreatureGroup(scene, true) as CreatureGroup & { activeTraits: unknown[] }
    playerTeam.activeTraits = []
    const enemyTeam = new EnemyTeam(scene, true)
    Object.assign(scene, { playerTeam, enemyTeam })
    const hero = CharacterRegistry.create("arthas", scene, "hero")
    playerTeam.add(hero)
    hero.refreshStats()
    hero.setPosition(center.x + 200, center.y)
    return { scene, hero }
}

/** One floor of the boss encounter, saved and resumed through the real snapshot and persistence. */
function floor(plan: AdventureBossPlan, store: Storage, settings: Parameters<typeof generate>[0] = config) {
    const config = settings
    const map = generate(config)
    const center = world(map.room('chefe'))
    const { scene, hero } = arena()
    const king = MonsterRegistry.create(plan.monster, scene)
    king.id = "king"
    scene.enemyTeam.add(king)
    king.refreshStats()
    king.teleportTo(center.x, center.y)
    const group = new AdventureBossGroup(scene as Game, king, new AdventureEncounter("king", "host"), nav, bossPattern(plan), vi.fn(), true)
    group.center = center
    ;(king.control as AdventureBoss).center = center
    const layout = economyLayout(map, config),
        geo = new DungeonGeometry(map),
        sight = new DungeonVisibility(geo)
    const economy = new AdventureEconomy(new AdventureLoot(config, catalog), new Map(layout.chests.map((c) => [c.id, c.source])), ["maximus"])
    const roster = new AdventureRoster(new AdventurePersistence(catalog, store).read())
    roster.seat("maximus")
    const party = {
        humans: [],
        people: [],
        npc: new Map(),
        experience: new AdventureExperience({ level: 1, xp: 0, total: 0 }),
        flushExperience() {},
        snapshot: () => ({ members: [] }),
        selection: () => ({ revision: 1, serial: 0, roll: 0 }),
        resumeSelection() {},
    }
    const resumed = vi.fn()
    const flow = {
        phase: "battle",
        ruler: king,
        plan,
        group,
        snapshot: () => ({ phase: "battle", channels: [], revision: 0, boss: group.rotation.snapshot(), group: group.snapshot() }),
        resume: resumed,
    }
    const authority = { players: new Map(), snapshot: () => economy.snapshot(), loot: { catalog } }
    const snapshot = new AdventureFloorSnapshot(
        config,
        { formation: party, roster, authority, layout, gear: { consumed: [], rebuild() {} } } as never,
        sight,
        [],
        flow as never,
        [],
    )
    return { scene, hero, king, group, snapshot, resumed, roster, party, authority }
}

function storage() {
    let raw: string | null = null
    const store = {
        getItem: () => raw,
        setItem: (_: string, value: string) => void (raw = value),
        removeItem: () => void (raw = null),
    } as unknown as Storage
    vi.stubGlobal("localStorage", store)
    return store
}
const read = (store: Storage) => new AdventurePersistence(catalog, store).read()!
/** Health the target actually lost on each Nevasca impact. */
function nevascaDrops(target: Creature) {
    const drops: number[] = []
    const original = target.takeDamage.bind(target)
    target.takeDamage = ((...args: Parameters<Creature["takeDamage"]>) => {
        const before = target.health
        const result = original(...args)
        if (args[5] === "Nevasca") drops.push(before - target.health)
        return result
    }) as Creature["takeDamage"]
    return drops
}

describe("retomada do chefe procedural", () => {
    it.each(['lich','slime','forest_spider'])('retoma a habilidade real da sombra de %s e seus efeitos',species=>{
        const store=storage()
        onTestFinished(()=>vi.unstubAllGlobals())
        const plan=planFor('skeleton_necromancer')
        const setup=()=>{
            const a=floor(plan,store)
            const m=new Serginho(a.scene,'hero2')
            m.stance='middle'
            a.scene.playerTeam.add(m)
            m.refreshStats()
            m.setPosition(center.x+60,center.y)
            a.authority.players.set('guest',a.roster.seat('serginho').wallet)
            Object.assign(a.party,{humans:[{seat:'serginho',unit:m,encounter:{playerId:'guest'}}]})
            Object.assign(a.scene.time,{delayedCall:(ms:number)=>({remove(){},getRemaining:()=>ms})})
            let serial=0
            Object.assign(a.scene,{events:new Phaser.Events.EventEmitter(),arenaBounds:{left:0,top:0,right:4096,bottom:4096}})
            const encounter=new AdventureEncounter('test','guest')
            m.control=new AdventureCompanion(m,encounter,nav,0)
            a.scene.events.on('adventure-summon',(u:Creature)=>{
                u.id=`summon:${++serial}`
                const ai=new AdventureCompanion(u,encounter,nav,1)
                ai.leader=m
                u.control=ai
                u.adventureCombat=new AdventureCombatState(u,()=>{})
            })
            return {...a,m}
        }
        let a=setup()
        a.group.begin()
        const data=capture(MonsterRegistry.create(species,a.scene),species!=='forest_spider','Soberana',1)
        a.m.army.load([data])
        let caster=a.m.army.create(data,a.m).unit
        if(species==='forest_spider')caster.teleportTo(a.king.x+24,a.king.y)
        caster.target=a.king
        caster.health*=.6
        expect(caster.maxMana).toBeGreaterThan(0)
        caster.gainMana(caster.maxMana)
        expect(caster.mana).toBe(0)
        if(species==='lich'||species==='forest_spider'){
            a.scene.combatClock.advance(100)
            caster.update(100,100)
            if(species==='forest_spider'){
                caster.adventureCombat!.engage()
                a.m.gainMana(a.m.maxMana)
                expect(caster.active).toBe(false)
            }
            a.snapshot.save()
            const mid=read(store).floor!
            const warning=mid.actors.find(u=>u.id===caster.id)?.actions.shadowCast?.strike
            if(!warning)throw Error('Aviso da sombra perdido')
            expect(warning.remaining).toBe(warning.duration-100)
            const resumed=setup()
            resumed.snapshot.resume(mid,()=>{})
            resumed.snapshot.resumeActions(mid)
            const shadow=resumed.m.army.field.get(data.id)!.unit
            if(species==='forest_spider'){
                expect(shadow.active).toBe(false)
                expect(shadow.casting).toBe(false)
                resumed.snapshot.save()
                expect(read(store).floor!.actors.find(u=>u.id===caster.id)?.actions.shadowCast?.strike).toEqual(warning)
                for(const game of [a,resumed]){
                    const spider=game.m.army.field.get(data.id)!.unit
                    Object.assign(game.scene,{combatProximity:permissive({queryCircle:()=>[game.king],queryAvoidanceNeighbors:()=>[]})})
                    game.m.army.form.end()
                    expect(Math.hypot(spider.x-game.king.x,spider.y-game.king.y)).toBeLessThan(spider.calculateAttackRange())
                    const attack=vi.spyOn(spider,'startAttack')
                    const velocity=vi.spyOn(spider,'setVelocity')
                    const damage=vi.spyOn(game.king,'takeDamage')
                    const advance=(ms:number)=>{
                        game.scene.combatClock.advance(ms)
                        spider.update(0,ms)
                    }
                    advance(warning.remaining-1)
                    expect(attack).not.toHaveBeenCalled()
                    expect(velocity.mock.calls.some(([x,y])=>!!x||!!y)).toBe(false)
                    expect(spider.casting).toBe(true)
                    expect(spider.mana).toBe(0)
                    expect(damage).not.toHaveBeenCalled()
                    advance(1)
                    expect(attack).not.toHaveBeenCalled()
                    expect(velocity.mock.calls.some(([x,y])=>!!x||!!y)).toBe(false)
                    expect(game.king.webbed).toBe(true)
                    expect(spider.casting).toBe(false)
                    advance(1)
                    expect(damage).toHaveBeenCalledOnce()
                }
                return
            }
            Object.assign(resumed.scene,{combatProximity:permissive({queryCircle:()=>[resumed.king],queryAvoidanceNeighbors:()=>[]})})
            expect(shadow.casting).toBe(true)
            expect(shadow.mana).toBe(0)
            if(!(shadow instanceof Lich))throw Error('Lich ausente')
            const impact=vi.spyOn(shadow,'onBossStrike')
            const step=(ms:number)=>{
                resumed.scene.combatClock.advance(ms)
                shadow.update(0,ms)
            }
            step(warning.remaining-1)
            expect(impact).not.toHaveBeenCalled()
            step(1)
            expect(impact).toHaveBeenCalledOnce()
            step(1)
            expect(impact).toHaveBeenCalledOnce()
            expect(guardsRaised.get(shadow)).toBe(1)
            a=resumed
            caster=shadow
        }
        const child=a.scene.playerTeam.minions.getChildren().find(u=>u!==caster)!
        expect(child.active).toBe(true)
        a.snapshot.save()
        const saved=read(store).floor!
        expect(saved.actors.find(u=>u.id===caster.id)?.actions.shadowCast).toBeUndefined()
        expect(saved.actors.find(u=>u.id===child.id)?.summon?.summoner).toBe(caster.id)
        const b=setup()
        b.snapshot.resume(saved,()=>{})
        b.snapshot.resumeActions(saved)
        const back=b.m.army.field.get(data.id)!.unit
        const restored=b.scene.playerTeam.minions.getChildren().find(u=>u.id===child.id)!
        expect(restored.shadowSummoner).toBe(back)
        if(species==='lich'){
            expect(guardsRaised.get(back)).toBe(1)
            expect(restored.name).toBe('skeleton')
            b.snapshot.save()
            guardsRaised.set(back,reinforcementLimits.lich.total+1)
            expect(()=>b.snapshot.save()).toThrow()
            expect(read(store).floor!.actors.find(u=>u.id===caster.id)?.raised).toBe(1)
        }else{
            for(const [old,unit] of [[caster,back],[child,restored]]){
                if(!(old instanceof Slime&&unit instanceof Slime))throw Error('Slime ausente')
                expect(old.splitGeneration).toBeGreaterThan(0)
                expect(old.splitRemaining).toBeGreaterThan(0)
                for(const key of ['baseScale','scaleX','maxHealth','health','splitGeneration','splitRemaining','isClone'] as const)
                    expect(unit[key]).toBe(old[key])
                expect(unit.isInvulnerable).toBe(true)
            }
        }
        back.destroy(true)
        expect(restored.active).toBe(false)
    })
    it.each([false,true])('retoma Assimilação no chefe (Guarda com auxiliar: %s)',withGuard=>{
        const store=storage()
        onTestFinished(()=>{vi.unstubAllGlobals()})
        const plan=planFor('skeleton_necromancer')
        const setup=()=>{
            const a=floor(plan,store)
            const m=new Serginho(a.scene,'hero2')
            m.stance='middle'
            a.scene.playerTeam.add(m)
            m.refreshStats()
            m.setPosition(center.x+60,center.y)
            a.authority.players.set('guest',a.roster.seat('serginho').wallet)
            Object.assign(a.party,{humans:[{seat:'serginho',unit:m,encounter:{playerId:'guest'}}]})
            return {...a,m}
        }
        const a=setup()
        a.group.begin()
        if(!withGuard){
            a.m.gainMana(a.m.maxMana)
            expect(a.m.army.form.bonus).toBeDefined()
            a.scene.combatClock.advance(300)
            a.snapshot.save()
            const saved=read(store).floor!
            const legacy=saved.actors.find(u=>u.army)!
            expect(legacy.mana).toBe(0)
            legacy.mana=a.m.maxMana
            const b=setup()
            b.snapshot.resume(saved,()=>{})
            expect(b.m.mana).toBe(0)
            b.m.gainMana(b.m.maxMana)
            expect(b.m.mana).toBe(0)
            expect(b.m.army.field.size).toBe(0)
            expect(b.m.army.form.remaining).toBe(a.m.army.form.remaining)
            expect(b.m.army.form.bonus).toEqual(a.m.army.form.bonus)
            for(const k of ['attackDamage','abilityPower','attackSpeed','shield'] as const)
                expect(b.m[k]).toBeCloseTo(a.m[k])
            b.m.army.form.end()
            b.m.mana=b.m.maxMana/2
            b.snapshot.save()
            const c=setup()
            c.snapshot.resume(read(store).floor!,()=>{})
            expect(c.m.mana).toBe(b.m.mana)
            expect(c.m.army.form.bonus).toBeUndefined()
            return
        }
        const data=capture(a.king,true,'Soberana',1)
        a.m.army.load([data])
        const caster=a.m.army.create(data,a.m).unit
        caster.id='summon:1'
        caster.target=a.king
        caster.gainMana(caster.maxMana)
        const child=a.scene.playerTeam.minions.getChildren().find(u=>u.shadowSummoner===caster)!
        child.id='summon:2'
        caster.health=9
        const original=[caster.x,caster.y,caster.health]
        a.m.gainMana(a.m.maxMana)
        a.m.teleportTo(center.x-90,center.y)
        caster.setPosition(center.x,center.y)
        caster.health=caster.maxHealth
        expect(caster.active).toBe(false)
        expect(child.active).toBe(true)
        a.snapshot.save()
        const saved=read(store).floor!
        const suspended=saved.actors.find(u=>u.id===caster.id)!
        expect([suspended.x,suspended.y,suspended.health]).toEqual(original)
        expect(saved.actors.find(u=>u.id===child.id)?.summon?.summoner).toBe(caster.id)
        const b=setup()
        b.snapshot.resume(saved,()=>{})
        const back=b.m.army.field.get(data.id)!
        expect(back.absorbed).toBe(true)
        const restored=b.scene.playerTeam.minions.getChildren().find(u=>u.id===child.id)!
        expect(restored.active).toBe(true)
        expect(restored.shadowSummoner).toBe(back.unit)
        b.m.army.form.end()
        expect(back.unit.active).toBe(true)
        expect([back.unit.x,back.unit.y,back.unit.health]).toEqual(original)
        expect(restored.active).toBe(true)
    })
    it("salva a Aljava da convidada ausente após a remoção da invocação", () => {
        const store = storage()
        try {
            const plan = planFor("skeleton_necromancer")
            const a = floor(plan, store)
            a.group.begin()
            const guard = MonsterRegistry.create(skeletonSummons[0], a.scene)
            guard.master = a.king
            a.scene.enemyTeam.minions.add(guard)
            guard.reset()
            guard.teleportTo(center.x + 30, center.y)
            a.group.adopt(guard)
            const luna = CharacterRegistry.create("luna", a.scene, "guest")
            luna.stance = "middle"
            a.scene.playerTeam.add(luna)
            luna.refreshStats()
            luna.setPosition(center.x + 80, center.y)
            a.authority.players.set("guest", a.roster.seat("luna").wallet)
            Object.assign(a.party, { humans: [{ seat: "luna", unit: luna, encounter: { playerId: "guest" } }] })
            luna.target = guard
            Object.assign(a.scene.projectiles, { add() {}, remove() {} })
            const rng = runtime.Math.RND
            try {
                runtime.Math.RND = { ...rng, frac: () => 0.5 }
                luna.landAttack()
            } finally {
                runtime.Math.RND = rng
            }
            a.snapshot.save()
            const shots = (state: FloorState) => state.actors.find(actor => actor.id === "luna")!.actions.lunarShots!
            const saved = read(store).floor!
            expect(shots(saved).some(s => s.kind === "arrow")).toBe(true)
            const extra = shots(saved).filter(s => s.kind === "arcane")
            expect(extra.length).toBeGreaterThan(0)
            expect(extra.every(s => s.target === guard.id && s.wait > 0)).toBe(true)
            const solo = floor(plan, store)
            solo.snapshot.resume(saved, () => {})
            solo.snapshot.resumeActions(saved)
            expect(solo.group.minions).toHaveLength(1)
            solo.snapshot.save()
            expect(shots(read(store).floor!)).toEqual(shots(saved))
            solo.group.finish()
            solo.snapshot.save()
            const next = read(store).floor!
            expect(next.actors.some(actor => actor.id === guard.id)).toBe(false)
            expect(shots(next)).toEqual(extra.map(s => ({ ...s, target: null })))
        } finally {
            vi.unstubAllGlobals()
        }
    })
    it.each(['livre', 'ocupado', 'parede', 'alternativa', 'sem passagem'])('Salto da Fenda preserva o destino anunciado na retomada: %s', obstruction => {
        const {scene,hero} = arena()
        const crawler = MonsterRegistry.create('abyssal_crawler', scene)
        scene.enemyTeam.add(crawler)
        crawler.refreshStats()
        crawler.teleportTo(center.x,center.y)
        hero.teleportTo(center.x+120,center.y)
        const ally = CharacterRegistry.create('arthas',scene,'ally')
        scene.playerTeam.add(ally)
        ally.refreshStats()
        ally.teleportTo(center.x-100,center.y)
        for (const u of [hero,ally,crawler]) {
            u.setScale(1)
            Object.assign(u,{originX:.5,originY:.75,width:64,height:64})
            Object.assign(u.body,{sourceWidth:32,sourceHeight:32,offset:{x:16,y:16}})
        }
        const clear = vi.fn((_from: Creature, _to: {x:number,y:number}) => true)
        if (obstruction === 'alternativa') {
            ally.teleportTo(hero.x - 34, hero.y)
            clear.mockReturnValueOnce(false)
        }
        if (obstruction === 'sem passagem') clear.mockReturnValue(false)
        const ability = new AdventureSpeciesAbility(crawler, {...nav, clear} as unknown as DungeonNavigation, ()=>true)
        const step = (now:number) => ability.step(now,true,120,hero,[hero,ally],false)
        if (obstruction === 'sem passagem') {
            expect(step(0)).toBe(false)
            expect(ability.warning).toBeUndefined()
            return
        }
        expect(step(0)).toBe(true)
        const {landing,duration} = ability.warning!
        expect(landing).toBeDefined()
        if (obstruction === 'alternativa') {
            expect(clear).toHaveBeenCalledTimes(2)
            expect(clear.mock.calls[0][1].y).toBeLessThan(hero.y)
            expect(landing).toEqual(clear.mock.calls[1][1])
            expect(landing!.y).toBeGreaterThan(hero.y)
            expect(bodiesOverlap(landing!,placedBody(crawler).extents,placedBody(ally))).toBe(false)
        }
        expect(bodiesOverlap(landing!,placedBody(crawler).extents,placedBody(hero))).toBe(false)
        expect(clear).toHaveBeenCalledWith(crawler,landing,placedBody(crawler).extents)
        ability.resume(ability.snapshot(0),0)
        if (obstruction === 'ocupado') ally.teleportTo(landing!.x,landing!.y)
        if (obstruction === 'parede') clear.mockReturnValue(false)
        const hp = hero.health
        step(duration)
        const landed = obstruction === 'livre' || obstruction === 'alternativa'
        expect(crawler).toMatchObject(landed ? landing! : center)
        if (landed) expect(hero.health).toBeLessThan(hp)
        else expect(hero.health).toBe(hp)
    })
    it('o colapso respeita o percurso, a velocidade voluntária e o fim da atração', () => {
        const store = storage()
        const settings = { theme:'abyssal-void', seed:1327, floor:1, size:'small' } as const
        const plan = bossPlan(settings)
        const {king,group,hero} = floor(plan,store,settings)
        king.scene.arenaBounds = {left:0,top:0,right:4096,bottom:4096}
        for (const actor of [king,hero]) {
            actor.setScale(1)
            Object.assign(actor,{originX:.5,originY:.75,width:64,height:64})
            Object.assign(actor.body,{sourceWidth:32,sourceHeight:32,offset:{x:16,y:16},velocity:{x:0,y:0}})
        }
        group.begin()
        const boss = king.control as AdventureBoss
        king.target = hero
        hero.teleportTo(king.x+110,king.y)
        boss.resume({index:plan.attacks.indexOf('gravity'),enraged:false,cooldown:0,strike:undefined})
        boss.tick(1,[hero])
        const effect = group.rotation.preparation!
        const step = boss.strike!.duration/10
        const start = hero.x
        const wall = vi.fn(()=>false)
        effect.tick(step,[hero],wall)
        expect(wall).toHaveBeenCalled()
        expect(hero.x).toBe(start)
        hero.rooted = true
        effect.tick(step,[hero],()=>true)
        expect(hero.x).toBe(start)
        hero.rooted = false
        effect.tick(step,[hero],()=>true)
        expect(hero.x).toBeLessThan(start)
        expect(hero.x+hero.speed*step/1000).toBeGreaterThan(start)
        const end = hero.x
        boss.strike!.remaining = step
        effect.tick(step,[hero],()=>true)
        expect(hero.x).toBe(end)
        vi.unstubAllGlobals()
    })
    it.each([
        ['celestial-temple',1483,'seraph','sky-aegis','light-judgment'],
        ['abyssal-void',1327,'devourer','gravity','void-waves'],
    ] as const)('preserva preparação e faixas na prévia %s', (theme,seed,monster,prep,area) => {
        const settings = { theme, seed, size:'small', floor:1 } as const
        const plan = bossPlan(settings)
        expect(plan.monster).toBe(monster)
        expect(plan.attacks).toEqual(expect.arrayContaining([prep,area]))
        for (const id of [prep,area]) {
            const store = storage()
            const a = floor(plan,store,settings)
            a.group.begin()
            const boss = a.king.control as AdventureBoss
            a.king.target = a.hero
            a.hero.setPosition(a.king.x+80,a.king.y)
            boss.resume({index:plan.attacks.indexOf(id),enraged:false,cooldown:0,strike:undefined})
            const other = a.king.shield = 23
            boss.tick(1,[a.hero])
            const held = boss.strike!
            expect(held).toBeDefined()
            if (id===area) expect(held.lanes!.length).toBeGreaterThan(1)
            if (id==='sky-aegis') expect(a.king.shield).toBeGreaterThan(other)
            boss.tick(held.duration/3,[a.hero])
            a.snapshot.save()
            const saved = read(store)
            const b = floor(saved.boss!,store,settings)
            b.snapshot.resume(saved.floor!,()=>{})
            const back = b.king.control as AdventureBoss
            back.resume(saved.floor!.expedition.boss)
            expect(back.strike?.remaining).toBeCloseTo(held.remaining)
            expect(back.strike?.lanes).toEqual(held.lanes)
            expect(back.strike?.aegis).toEqual(held.aegis)
            expect(b.king.shield).toBeCloseTo(a.king.shield)
            const lane = held.lanes?.[0]
            const inside = lane ? {x:(lane.origin.x+lane.points[0].x)/2,y:(lane.origin.y+lane.points[0].y)/2} : held.origin
            const escaped = CharacterRegistry.create('arthas',b.scene,'escaped')
            b.scene.playerTeam.add(escaped)
            escaped.refreshStats()
            b.hero.teleportTo(inside.x,inside.y)
            escaped.teleportTo(inside.x,inside.y)
            expect(hit(back.strike!,b.hero)).toBe(true)
            const fx = vi.spyOn(b.scene,'onHitFx')
            const hp = b.hero.health, safeHp = escaped.health
            const targets = [b.hero,escaped]
            back.tick(back.strike!.remaining/2,targets)
            expect(b.hero.health).toBe(hp)
            expect(fx).not.toHaveBeenCalled()
            escaped.teleportTo(held.origin.x+512,held.origin.y+512)
            expect(hit(back.strike!,escaped)).toBe(false)
            back.tick(back.strike!.remaining,targets)
            expect(back.strike).toBeUndefined()
            expect(b.hero.health).toBeLessThan(hp)
            expect(escaped.health).toBe(safeHp)
            expect(fx).toHaveBeenCalledTimes(1)
            expect(fx.mock.calls[0][3]).toBe(b.hero)
            expect(b.king.shield).toBeCloseTo(other)
            vi.unstubAllGlobals()
        }
    })
    it.each(skeletonSummons.filter((n, i) => skeletonSummons.indexOf(n) === i))("grava e restaura a invocação %s do Necromante uma única vez", (name) => {
        const store = storage()
        const plan = planFor("skeleton_necromancer")
        const a = floor(plan, store)
        a.group.begin()
        const summon = MonsterRegistry.create(name, a.scene)
        summon.master = a.king
        a.scene.enemyTeam.minions.add(summon)
        summon.reset()
        summon.teleportTo(center.x + 30, center.y)
        a.group.adopt(summon)
        expect(() => a.snapshot.save()).not.toThrow()
        const saved = read(store)
        const actor = saved.floor!.actors.find((u) => u.id === "king:summon:1")!
        expect(actor.name).toBe(name)
        expect(actor.minion).toBeDefined()
        expect(actor.summon).toBeUndefined()
        expect(saved.boss).toEqual(plan)

        const b = floor(saved.boss!, store)
        b.snapshot.resume(saved.floor!, () => {})
        expect(b.group.minions).toHaveLength(1)
        const [back] = b.group.minions
        expect(back.name).toBe(name)
        expect(back.id).toBe("king:summon:1")
        expect(back.master).toBe(b.king)
        expect(back.getEnemyTeam()).toBe(b.scene.playerTeam)
        vi.unstubAllGlobals()
    })

    it("o Slime original volta com o tamanho e a geração da divisão, sem virar clone", () => {
        const store = storage()
        const plan = planFor("slime")
        const a = floor(plan, store)
        a.group.begin()
        const king = a.king as Slime
        const scale = king.baseScale
        king.health = king.maxHealth * slimeSplitHealthThreshold + 1
        king.takeDamage(2, a.hero, "true")
        expect(a.group.lineage).toHaveLength(2)
        expect(king.splitGeneration).toBeGreaterThan(0)
        expect(king.baseScale).toBeLessThan(scale)
        a.snapshot.save()
        const saved = read(store)
        expect(saved.floor!.actors.find((u) => u.id === "king")!.lineage).toEqual({
            generation: king.splitGeneration,
            scale: king.baseScale,
            maxHealth: king.maxHealth,
        })

        const b = floor(saved.boss!, store)
        const original = b.king as Slime
        expect(original.baseScale).not.toBe(king.baseScale)
        b.snapshot.resume(saved.floor!, () => {})
        expect(original.splitGeneration).toBe(king.splitGeneration)
        expect(original.baseScale).toBe(king.baseScale)
        expect(original.scale).toBe(king.baseScale)
        expect(original.isClone).toBe(false)
        expect(b.group.lineage).toHaveLength(2)
        expect((b.group.lineage[1] as Slime).isClone).toBe(true)
        vi.unstubAllGlobals()
    })

    it("um save sem estado do grupo retoma a vida máxima do chefe e ainda entra em fúria", () => {
        const store = storage()
        const plan = planFor("skeleton")
        const a = floor(plan, store)
        a.group.begin()
        a.king.health = a.king.maxHealth * 0.9
        a.snapshot.save()
        const saved = read(store)
        // Saves written before the boss group existed carry no `expedition.group`.
        const legacy = structuredClone(saved.floor!) as FloorState
        delete (legacy.expedition as { group?: unknown }).group

        const b = floor(saved.boss!, store)
        b.snapshot.resume(legacy, () => {})
        const boss = b.king.control as AdventureBoss
        expect(b.group.vitality().max).toBe(b.king.maxHealth)
        expect(boss.enraged).toBe(false)
        b.king.target = b.hero
        boss.tick(1, [b.hero])
        expect(boss.enraged).toBe(false)
        b.king.health = b.king.maxHealth * bossBalance.enrage * 0.9
        boss.tick(1, [b.hero])
        expect(boss.enraged).toBe(true)
        vi.unstubAllGlobals()
    })

    it("a composição e o golpe em preparação sobrevivem à gravação e à hidratação", () => {
        const store = storage()
        const plan = planFor("zombie")
        const a = floor(plan, store)
        a.group.begin()
        const boss = a.king.control as AdventureBoss
        a.king.target = a.hero
        a.hero.setPosition(center.x + 20, center.y)
        boss.resume({ index: 1, enraged: false, cooldown: 0, strike: undefined })
        boss.tick(1, [a.hero])
        const held = boss.strike!
        expect(held).toBeDefined()
        a.snapshot.save()
        const saved = read(store)
        expect(saved.boss).toEqual(plan)

        const b = floor(saved.boss!, store)
        b.snapshot.resume(saved.floor!, () => {})
        const back = b.king.control as AdventureBoss
        back.resume(saved.floor!.expedition.boss)
        expect(b.king.name).toBe(plan.monster)
        expect(back.pattern.map((x) => x.name)).toEqual(bossPattern(plan).map((x) => x.name))
        expect(back.strike).toBeDefined()
        expect(back.strike!.kind).toBe(held.kind)
        expect(back.strike!.name).toBe(held.name)
        expect(back.strike!.name).toBe(bossPattern(plan)[held.kind].name)
        expect(back.strike!.shape).toBe(held.shape)
        expect(back.strike!.remaining).toBeCloseTo(held.remaining)
        vi.unstubAllGlobals()
    })
})

describe("aviso entregue à formação", () => {
    it("entrega o aviso de espécie criado no update da criatura e o cancelamento, uma vez cada", () => {
        const warn = vi.fn()
        const relay = new AdventureWarningRelay(warn)
        const bote = { kind: 0, origin: center, points: [center], angle: 0, radius: 1, length: 40, duration: 500, remaining: 500, shape: "strip" } as Strike
        let warning: Strike | undefined
        // Frame 1: the creature update announces the Bote before the rotation tick reads it.
        warning = bote
        expect(relay.deliver(warning)).toBe(true)
        expect(warn).toHaveBeenLastCalledWith(bote)
        // Frame 2: nothing changed, nothing is sent again.
        expect(relay.deliver(warning)).toBe(false)
        // Frame 3: the update lands and clears the warning.
        warning = undefined
        expect(relay.deliver(warning)).toBe(true)
        expect(warn).toHaveBeenLastCalledWith(undefined)
        expect(warn).toHaveBeenCalledTimes(2)
        // Resuming hands the same source again, even if it matches the last delivery.
        relay.deliver(bote)
        expect(relay.deliver(bote, true)).toBe(true)
        expect(warn).toHaveBeenCalledTimes(4)
        relay.silence()
        expect(relay.deliver(undefined)).toBe(false)
    })
})

describe("habilidade nativa do chefe", () => {
    it.each(["skeleton", "zombie", "skeleton_archer", "skeleton_assassin", "skeleton_drainer", "skeleton_pyromancer", "demonic"])(
        "%s não causa dano fora da rotação anunciada",
        (name) => {
            const { scene, hero } = arena()
            const king = MonsterRegistry.create(name, scene) as Creature
            scene.enemyTeam.add(king)
            king.refreshStats()
            king.teleportTo(hero.x - 10, hero.y)
            new AdventureBossGroup(scene as Game, king, new AdventureEncounter("king", "host"), nav, bossPattern(planFor(name)), vi.fn(), true)
            const boss = king.control as AdventureBoss
            king.target = hero
            king.mana = king.maxMana
            expect(boss.canCast()).toBe(false)
        },
    )
    it.each(["slime", "skeleton_necromancer", "armored_skeleton"])("%s mantém a própria conjuração, que não fere heróis", (name) => {
        const { scene, hero } = arena()
        const king = MonsterRegistry.create(name, scene) as Creature
        scene.enemyTeam.add(king)
        king.refreshStats()
        king.teleportTo(hero.x - 10, hero.y)
        new AdventureBossGroup(scene as Game, king, new AdventureEncounter("king", "host"), nav, bossPattern(planFor(name)), vi.fn(), true)
        king.target = hero
        king.mana = king.maxMana
        expect((king.control as AdventureBoss).canCast()).toBe(true)
    })
    it("o Piromante invocado pelo Necromante planta a abóbora pela mana regenerada, e o Piromante chefe não", () => {
        const { scene, hero } = arena()
        const king = MonsterRegistry.create("skeleton_necromancer", scene) as Creature
        scene.enemyTeam.add(king)
        king.refreshStats()
        king.teleportTo(center.x, center.y)
        const group = new AdventureBossGroup(scene as Game, king, new AdventureEncounter("king", "host"), nav, bossPattern(planFor("skeleton_necromancer")), vi.fn(), true)
        const summon = MonsterRegistry.create("skeleton_pyromancer", scene) as SkeletonPyromancer
        summon.master = king
        scene.enemyTeam.minions.add(summon)
        summon.reset()
        summon.teleportTo(center.x + 30, center.y)
        group.adopt(summon)
        summon.target = hero
        expect(summon.mana).toBe(0)
        const casts: number[] = []
        const cast = summon.castAbility.bind(summon)
        summon.castAbility = () => {
            // Mana is spent before the cast runs; the pumpkin count proves it was not planted early.
            casts.push(summon.pendingPumpkins().length)
            return cast()
        }
        let frames = 0
        while (casts.length < 2 && frames++ < 10_000) summon.regenMana(16)
        expect(casts).toEqual([0, 1])
        expect(summon.pendingPumpkins()).toHaveLength(2)
        expect(summon.mana).toBeLessThan(summon.maxMana)

        const boss = MonsterRegistry.create("skeleton_pyromancer", scene) as SkeletonPyromancer
        scene.enemyTeam.add(boss)
        boss.refreshStats()
        new AdventureBossGroup(scene as Game, boss, new AdventureEncounter("king", "host"), nav, bossPattern(planFor("skeleton_pyromancer")), vi.fn(), true)
        boss.target = hero
        for (let i = 0; i < 2000; i++) boss.regenMana(16)
        expect(boss.mana).toBe(boss.maxMana)
        expect(boss.pendingPumpkins()).toHaveLength(0)
    })
    it("a abóbora pendente do Piromante invocado some com ele quando o Necromante morre", () => {
        const { scene, hero } = arena()
        const king = MonsterRegistry.create("skeleton_necromancer", scene) as Creature
        scene.enemyTeam.add(king)
        king.refreshStats()
        king.teleportTo(center.x, center.y)
        const group = new AdventureBossGroup(scene as Game, king, new AdventureEncounter("king", "host"), nav, bossPattern(planFor("skeleton_necromancer")), vi.fn(), true)
        group.begin()
        const summon = MonsterRegistry.create("skeleton_pyromancer", scene) as SkeletonPyromancer
        summon.master = king
        scene.enemyTeam.minions.add(summon)
        summon.reset()
        summon.teleportTo(center.x + 30, center.y)
        group.adopt(summon)
        summon.target = hero
        let frames = 0
        while (summon.pendingPumpkins().length === 0 && frames++ < 10_000) summon.regenMana(16)
        const planted = (summon as unknown as { pumpkins: Set<{ onExplode(): void; once(e: string, f: () => void): void }> }).pumpkins
        const pumpkins = [...planted]
        expect(pumpkins).toHaveLength(1)
        const defused = vi.fn()
        for (const p of pumpkins) p.once("destroy", defused)
        // The party kills the master before the fuse ends and stays in the room.
        king.health = 1
        king.takeDamage(king.maxHealth * 10, hero, "true")
        expect(group.minions).toHaveLength(0)
        expect(defused).toHaveBeenCalledTimes(pumpkins.length)
        expect(planted.size).toBe(0)
        // Phaser clears the scene of a destroyed creature: a late detonation must not reach it.
        Object.assign(summon, { scene: undefined })
        for (const p of pumpkins) expect(() => p.onExplode()).not.toThrow()
    })
    /** The invocation builds mana by the normal regeneration until its Nevasca is announced. */
    function summonedCryomancer(a: ReturnType<typeof floor>) {
        a.group.begin()
        const summon = MonsterRegistry.create("skeleton_cryomancer", a.scene) as SkeletonCryomancer
        summon.master = a.king
        a.scene.enemyTeam.minions.add(summon)
        summon.reset()
        summon.teleportTo(center.x + 100, center.y)
        a.group.adopt(summon)
        summon.target = a.hero
        const announce = () => {
            for (let i = 0; i < 10_000 && !summon.blizzard.warning; i++) summon.regenMana(16)
            return summon.blizzard.warning
        }
        return { summon, announce }
    }
    it.each(["hidden", "exposed", "priority"])("salva sem Cássio após o desaparecimento da vítima em %s", phase => {
        const store = storage()
        onTestFinished(() => { vi.unstubAllGlobals() })
        const plan = planFor("skeleton_necromancer")
        const a = floor(plan, store)
        const { summon } = summonedCryomancer(a)
        // Drive the guest's cast with the combat clock against the floor's actual guard.
        const { u: guest, scene, charge, frame, t } = adventure()
        t.setActive(false)
        Object.assign(scene, { enemyTeam: a.scene.enemyTeam })
        guest.teleportTo(center.x + 200, center.y)
        summon.maxHealth = 10000
        summon.health = 5000
        charge()
        expect(guest.ritual?.victim).toBe(summon)
        if (phase !== "hidden") frame(rites.hidden)
        if (phase === "priority") frame(rites.exposed)
        frame(15)
        const seat = a.roster.seat("cassio")
        a.authority.players.set("guest", seat.wallet)
        Object.assign(a.party, { humans: [{ seat: seat.hero, unit: guest, encounter: { playerId: "guest" } }] })
        a.snapshot.save()
        const first = read(store)
        const action = (s: FloorState) => s.actors.find(actor => actor.id === "cassio")!.actions.ranged
        const original = action(first.floor!)!
        expect(original).toMatchObject({ kind: "cassio", state: { phase, victim: summon.id } })

        const b = floor(plan, store)
        b.snapshot.resume(first.floor!, () => {})
        b.snapshot.resumeActions(first.floor!)
        b.snapshot.save()
        const alive = read(store)
        expect(action(alive.floor!)).toEqual(original)
        const [guard] = b.group.minions
        // Phaser drops the scene on destruction; the test sprite only clears active.
        guard.once("destroy", () => { Object.assign(guard, { scene: undefined }) })
        b.king.takeDamage(b.king.maxHealth * 10, b.hero, "true")
        expect(b.group.minions).toHaveLength(0)
        b.snapshot.save()
        const next = read(store)
        expect(next.revision).toBe(alive.revision + 1)
        expect(next.floor!.actors.some(actor => actor.id === summon.id)).toBe(false)
        if (phase === "priority") expect(action(next.floor!)).toBeUndefined()
        else {
            const pending = action(next.floor!)!
            expect(pending).toEqual({ ...original, state: { ...original.state, victim: undefined } })
            expect(pending.state).not.toHaveProperty("victim")
            if (pending.kind !== "cassio" || pending.state.phase === "priority") throw Error("Ritual ausente")
            const back = adventure()
            const { origin, remaining } = pending.state
            const actor = next.floor!.actors.find(actor => actor.id === "cassio")!
            back.u.teleportTo(actor.x, actor.y)
            back.t.teleportTo(origin.x - 100, origin.y)
            Object.assign(back.t.control!, { encounterGroup: pending.state.group })
            const hits = vi.spyOn(back.t, "takeDamage")
            restoreRanged(back.u, pending, new Map())
            back.frame(remaining - 1)
            expect(hits).not.toHaveBeenCalled()
            expect(back.u.ritual?.phase).toBe(phase)
            const { health, x, y } = back.t
            const shown = vi.spyOn(damageNumbers, "showDamageText")
            onTestFinished(() => { shown.mockRestore() })
            const start = back.fx.length
            back.frame(1)
            const crosses = back.fx.slice(start).filter(fx => fx.sprite === "fx-last-rites-cross")
            if (phase === "hidden") {
                expect(back.t.health).toBeLessThan(health)
                expect(shown).toHaveBeenCalledTimes(1)
                const [, hitX, hitY, amount, options] = shown.mock.calls[0]
                expect(options?.source).toBe(back.t)
                expect(options?.type).toBe("holy")
                expect([hitX, hitY, amount]).toEqual([x, y, Math.round(health - back.t.health)])
                expect(crosses).toHaveLength(1)
                expect(crosses[0]).toMatchObject({ x, y: y - 14 })
                back.frame(rites.exposed)
            } else {
                expect(back.t.health).toBe(health)
                expect(shown).not.toHaveBeenCalled()
                expect(crosses).toHaveLength(0)
            }
            expect(hits).toHaveBeenCalledTimes(phase === "hidden" ? 1 : 0)
            expect(back.u.ritual).toBeUndefined()
            expect(back.u).toMatchObject(origin)
        }
        expect(next.seats).toEqual(alive.seats)
    })
    it("a Nevasca anunciada pelo Criomante invocado volta com a mesma área, o tempo restante e um único impacto", () => {
        const store = storage()
        const plan = planFor("skeleton_necromancer")
        const a = floor(plan, store)
        const { summon, announce } = summonedCryomancer(a)
        const control = summon.control as AdventureBoss
        expect(announce()).toBeDefined()
        const announced = structuredClone(control.warning!)
        expect(announced.name).toBe("Nevasca")
        a.scene.combatClock.advance(400)
        summon.update(a.scene.combatClock.nowMs, 400)
        const remaining = control.warning!.remaining
        expect(remaining).toBeLessThan(announced.duration)
        a.snapshot.save()
        const saved = read(store)
        expect(saved.floor!.actors.find((u) => u.id === "king:summon:1")!.actions.blizzard).toBeDefined()

        const b = floor(saved.boss!, store)
        // Every clip the resumed summon plays, in order: the idle pose first, then the cast again.
        const clips: unknown[] = []
        b.group.onJoin = (u) => {
            const play = u.play.bind(u)
            u.play = ((key: Parameters<Creature["play"]>[0], ignore?: boolean) => (clips.push(key), play(key, ignore))) as Creature["play"]
            u.getAnimation = () => ({}) as never
        }
        b.snapshot.resume(saved.floor!, () => {})
        b.snapshot.resumeActions(saved.floor!)
        const [back] = b.group.minions
        const resumed = back.control as AdventureBoss
        expect(clips.length).toBeGreaterThan(1)
        expect(clips.at(-1)).toMatchObject({ key: back.animator.keyFor("casting"), repeat: 0 })
        expect(resumed.warning).toBeDefined()
        expect(resumed.warning!.points).toEqual(announced.points)
        expect(resumed.warning!.origin).toEqual(announced.origin)
        expect(resumed.warning!.radius).toBe(announced.radius)
        expect(resumed.warning!.remaining).toBeCloseTo(remaining)
        // The resume spends no mana again: the bar stays as saved.
        expect(back.mana).toBe(summon.mana)
        // The hero stands inside the announced area: the Nevasca lands once.
        b.hero.setPosition(announced.points[0].x, announced.points[0].y)
        back.target = b.hero
        const drops = nevascaDrops(b.hero)
        for (let i = 0; i < 20; i++) {
            b.scene.combatClock.advance(100)
            back.update(b.scene.combatClock.nowMs, 100)
        }
        expect(drops).toHaveLength(1)
        expect(drops[0]).toBeGreaterThan(0)
        expect(resumed.warning).toBeUndefined()
        vi.unstubAllGlobals()
    })
    it("a mana do Criomante invocado continua da gravada depois do impacto, sem Nevasca imediata", () => {
        const store = storage()
        const plan = planFor("skeleton_necromancer")
        const a = floor(plan, store)
        const { summon, announce } = summonedCryomancer(a)
        expect(announce()).toBeDefined()
        for (let i = 0; i < 20 && summon.blizzard.warning; i++) {
            a.scene.combatClock.advance(100)
            summon.update(a.scene.combatClock.nowMs, 100)
        }
        expect(summon.blizzard.warning).toBeUndefined()
        // Part of the bar refills before the save; that part must survive it.
        for (let i = 0; i < 40; i++) summon.regenMana(16)
        const mana = summon.mana
        expect(mana).toBeGreaterThan(0)
        expect(mana).toBeLessThan(summon.maxMana)
        a.snapshot.save()
        const saved = read(store)
        expect(saved.floor!.actors.find((u) => u.id === "king:summon:1")!.mana).toBe(mana)

        const b = floor(saved.boss!, store)
        b.snapshot.resume(saved.floor!, () => {})
        b.snapshot.resumeActions(saved.floor!)
        const [back] = b.group.minions as SkeletonCryomancer[]
        back.target = b.hero
        expect(back.mana).toBe(mana)
        expect(back.blizzard.warning).toBeUndefined()
        let frames = 0
        while (!back.blizzard.warning && frames++ < 10_000) back.regenMana(16)
        expect(back.blizzard.warning).toBeDefined()
        expect(back.mana).toBeLessThan(back.maxMana)
        vi.unstubAllGlobals()
    })
    it("a lista de invocações validada é a mesma que o Necromante usa", () => {
        expect(Skeleton.weightedList).toEqual([...skeletonSummons])
    })
})
