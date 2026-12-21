import { expect, it, vi } from "vitest"
const runtime = await vi.hoisted(async () => {
    const { createPhaserRuntimeStub } = await import("../support/phaserRuntimeStub")
    return Object.assign(globalThis, { Phaser: createPhaserRuntimeStub() }).Phaser
})
vi.mock("phaser", () => new Proxy({ __esModule: true }, {
    get: (o, k) => k === "default" ? runtime : k in o ? Reflect.get(o, k) : Reflect.get(runtime, k), has: () => true,
}))
import { createCreatureScene } from "../support/creatureWorld"
import { CharacterRegistry } from "../../src/game/creature/CharacterRegistry"
import { MonsterRegistry } from "../../src/game/creature/monsters/MonsterRegistry"
import { AdventureEncounter } from "../../src/game/systems/Adventure/AdventureEncounter"
import { AdventureBoss } from "../../src/game/systems/Adventure/Expedition/AdventureBoss"
import { ExpeditionRuntime } from '../../src/game/systems/Adventure/Expedition/ExpeditionRuntime'
import { heroFactor, scaleEnemy, royalStrikes, bossBalance } from "../../src/game/systems/Adventure/Expedition/AdventureBalance"
import { CombatClock } from "../../src/game/systems/CombatClock"
import { installAnimationClock } from '../support/phaserAnimationClock'
import { patterns } from '../../src/game/systems/Adventure/Expedition/SanctuaryAttacks'
import { dungeons, type DungeonTheme } from '../../src/game/systems/Adventure/Dungeon/DungeonThemeRegistry'

it.each(Object.keys(dungeons) as DungeonTheme[])('aumenta o primeiro golpe de %s sem repetir o impacto ao retomar', theme => {
    let previous = 0
    for (let humans = 1; humans <= 4; humans++) {
        const { scene } = createCreatureScene({ state: 'fighting' })
        Object.assign(scene, { floor: 1 })
        const u = MonsterRegistry.create(dungeons[theme].boss, scene)
        scaleEnemy(u, 1, humans, 0, true)
        u.refreshStats()
        u.minDamageMultiplier = u.maxDamageMultiplier = 1
        u.critChance = 0
        u.setPosition(0, 0)
        const target = CharacterRegistry.create('arthas', scene, 'hero')
        target.refreshStats()
        target.setPosition(10, 0)
        const create = () => new AdventureBoss(u, new AdventureEncounter('boss', 'host'), [], patterns[theme])
        const boss = create()
        boss.center = {x:0,y:0}
        boss.tick(boss.snapshot().cooldown, [target])
        boss.tick(boss.strike!.duration / 2, [target])
        const restored = create()
        restored.resume(boss.snapshot())
        expect(restored.strike).toEqual(boss.strike)
        restored.tick(restored.strike!.remaining - 1, [target])
        expect(target.health).toBe(target.maxHealth)
        restored.tick(1, [target])
        const damage = target.maxHealth - target.health
        expect(damage).toBeGreaterThan(previous)
        previous = damage
        restored.tick(1, [target])
        expect(target.maxHealth - target.health).toBe(damage)
    }
})

for (const name of ['skeleton_king','glacial_guardian','ancient_ent'] as const) {
    it.each(['lateral','far','wall','immune','frozen'])('%s: básico corpo a corpo de '+name, reason=>{
        const combatClock = new CombatClock()
        const { scene, anims } = createCreatureScene({state:'fighting',combatClock})
        const king = MonsterRegistry.create(name,scene)
        const target = CharacterRegistry.create('arthas',scene,'victim')
        king.refreshStats()
        target.refreshStats()
        Object.assign(scene,{playerTeam:{contains:()=>false,getChildren:()=>[target],minions:{}},enemyTeam:{}})
        king.team = scene.enemyTeam
        target.team = scene.playerTeam
        king.setPosition(100,100)
        target.setPosition(180,100)
        const walls: {x:number;y:number;width:number;height:number}[] = []
        const boss = new AdventureBoss(king,new AdventureEncounter('king','host'),walls)
        king.control = boss
        const clock = installAnimationClock(king,[...anims.animations.values()].map(a=>({key:a.key,frames:a.frames.length})))
        const after = vi.fn(), taken = vi.fn(), charge = vi.fn(()=>0)
        king.on('afterAttack',after)
        target.on('basic-attack-taken',taken)
        king.pendingAttackBonuses.set('test',charge)
        const hp = target.health
        boss.decide()
        expect(king.attacking).toBe(true)
        expect(boss.pendingTarget).toBe(target)
        target.setPosition(reason==='far'?400:180,112)
        if(reason==='wall')walls.push({x:130,y:70,width:10,height:80})
        if(reason==='immune')target.revivalProtectionUntil=Infinity
        if(reason==='frozen')king.frozen=true
        for(let i=0;i<240&&king.attacking;i++) {
            combatClock.advance(1000/60)
            boss.tick(combatClock.frameDeltaMs,[target])
            clock.step(combatClock.frameDeltaMs)
        }
        const landed = reason==='lateral'
        expect(target.health<hp).toBe(landed)
        for(const event of [taken,after,charge])expect(event).toHaveBeenCalledTimes(Number(landed))
        expect(king.pendingAttackBonuses.has('test')).toBe(!landed)
        expect(boss.bossDamage.revision).toBe(Number(landed))
        if(landed){
            const send = vi.fn()
            const expedition = Object.assign(Object.create(ExpeditionRuntime.prototype), {
                boss, king, flow:{phase:'battle',bossesDefeated:()=>0}, config:{floor:1}, channels:new Map(),session:{send},
                plan:{title:'Rei Esqueleto'}, group:{rotation:boss.rotation,vitality:()=>({health:king.health,max:king.maxHealth})},
            }) as ExpeditionRuntime
            expedition.sync()
            expect(expedition.view?.bossDamage).toBeCloseTo(hp-target.health)
            expect(send.mock.calls[0][1].bossDamage).toBeCloseTo(hp-target.health)
            expect(king.mana).toBeGreaterThan(0)
            expect(target.mana).toBeGreaterThan(0)
            king.gainMana(king.maxMana)
            expect(king.casting).toBe(false)
            boss.tick(1,[target])
            expect(boss.strike).toBeDefined()
        }
    })
}

it('volta da borda após perseguição e não anuncia uma faixa sem trajetória',()=>{
    const {scene}=createCreatureScene({state:'fighting'})
    const king=MonsterRegistry.create('skeleton_king',scene), target=CharacterRegistry.create('arthas',scene,'target')
    king.refreshStats(); target.refreshStats()
    const charge=royalStrikes.find(a=>a.shape==='strip')!
    const boss=new AdventureBoss(king,new AdventureEncounter('king','host'),[],[charge,royalStrikes[0]])
    boss.center={x:0,y:0}
    king.setPosition(charge.arenaLimit+12,0)
    target.setPosition(king.x-20,0)
    boss.tick(500,[target])
    const announced=boss.strike!, hp=target.health
    expect(announced.length).toBeGreaterThan(20)
    boss.tick(announced.duration,[target])
    expect(king.x).toBe(announced.points[0].x)
    expect(target.health).toBeLessThan(hp)
    boss.resume({index:0,enraged:false,cooldown:0,strike:undefined})
    king.setPosition(charge.arenaLimit+12,0)
    target.setPosition(king.x+20,0)
    target.health=hp
    boss.tick(1,[target])
    expect(boss.strike).toBeUndefined()
    boss.tick(1,[target])
    expect(boss.strike?.shape).toBe('circles')
})

it.each([0,1])("anuncia e executa uma investida no slot %i com teto próprio", (index) => {
    const { scene } = createCreatureScene({ state: "fighting" })
    const king = MonsterRegistry.create("skeleton_king", scene)
    const target = CharacterRegistry.create("arthas", scene, "target")
    king.refreshStats()
    target.refreshStats()
    king.setPosition(0, 0)
    target.setPosition(100, 0)
    const strip = royalStrikes.find(a => a.shape === "strip")!
    const limit = () => 5
    const boss = new AdventureBoss(king, new AdventureEncounter("king", "host"), [], index ? [royalStrikes[0],{ ...strip, limit }] : [{ ...strip, limit }])
    boss.resume({index,enraged:false,cooldown:0,strike:undefined})
    boss.center = { x: 0, y: 0 }
    boss.tick(500, [target])
    const s = boss.strike!
    expect(s).toMatchObject({ kind: index, shape: "strip", name: strip.name })
    expect(s.length).toBeGreaterThan(target.x)
    expect(s.points).toEqual([{ x: s.length, y: 0 }])
    const hp = target.health
    boss.tick(s.duration - 1, [target])
    expect(king.x).toBe(0)
    expect(target.health).toBe(hp)
    boss.tick(1, [target])
    expect(king.x).toBe(s.length)
    expect(hp - target.health).toBe(limit())
})

it.each([1, 10, 50])("resolve os quatro golpes no andar %i", floor => {
    const { scene } = createCreatureScene({ state: "fighting" })
    const clock = new CombatClock()
    Object.assign(scene, { floor, combatClock: clock })
    const king = MonsterRegistry.create("skeleton_king", scene)
    scaleEnemy(king, floor, 1, 5, true)
    king.refreshStats()
    king.setPosition(0, 0)
    king.minDamageMultiplier = king.maxDamageMultiplier = 1
    king.critChance = 0
    const boss = new AdventureBoss(king, new AdventureEncounter("king", "host"), [])
    boss.center = { x: 0, y: 0 }
    const targets = ["laherce", "vania", "arthas", "maximus"].map((name, i) => {
        const u = CharacterRegistry.create(name, scene, String(i))
        const level = floor + Number(i === 0 || i === 3)
        u.setAdventureLevel(level, heroFactor(level))
        u.refreshStats()
        u.health = u.maxHealth *= 10 // isolate damage math from lethal cleanup
        u.setPosition(10, 0)
        return u
    })
    // The last two units stand in the summons group; a duplicated primary must only be hit once.
    const getChildren = vi.fn((summons: boolean) => summons ? [...targets, targets[0]] : targets.slice(0, 2))
    Object.assign(scene, {playerTeam: {contains: () => false, getChildren, minions: {}}})
    const advance = (ms: number) => {
        while (ms > 0) {
            const step = Math.min(20, ms)
            clock.advance(step)
            boss.tick(clock.frameDeltaMs)
            ms -= step
        }
    }
    const basic = vi.fn()
    targets[0].on("basic-attack-taken", basic)
    for (const mode of ["normal", "critical", "boundary"]) for (const [kind, attack] of royalStrikes.entries()) {
        king.setPosition(0, 0)
        for (const u of targets) {
            u.setPosition(10, 0)
            u.canBeTargeted = true
            u.revivalProtectionUntil = 0
        }
        king.critChance = mode === "critical" ? 100 : 0
        king.minDamageMultiplier = king.maxDamageMultiplier = mode === "critical" ? 1.2 : 1
        if (mode === "critical") king.health = king.maxHealth / 3
        for (let i = 0; i < 120 && !boss.strike; i++) advance(20)
        const s = boss.strike!
        expect(s.kind).toBe(kind)
        expect(s.duration).toBe(attack.duration)
        if (mode === "boundary") targets[2].setPosition(900, 900)
        const start = clock.nowMs
        advance(s.duration - 1)
        for (const u of targets) expect(u.health).toBe(u.maxHealth)
        if (mode === "boundary") {
            const x = attack.shape === 'strip' ? s.length : s.points[0].x + s.radius
            targets[0].setPosition(x, 0)
            targets[1].setPosition(x + 0.01, 0)
            targets[2].setPosition(10, 0)
            targets[2].canBeTargeted = false
            targets[2].shield = 10
            targets[3].revivalProtectionUntil = clock.nowMs + 10
        }
        basic.mockClear()
        advance(1)
        expect(clock.nowMs - start).toBe(s.duration)
        expect(getChildren).toHaveBeenLastCalledWith(true, true)
        expect(boss.strike).toBeUndefined()
        expect(basic).toHaveBeenCalledTimes(attack.basic ? 1 : 0)
        const base = king[attack.attribute] * attack.factor * (boss.enraged ? bossBalance.fury : 1)
        const raw = mode === "critical" ? base * king.critDamageMultiplier * 1.2 : base
        for (const [i, u] of targets.entries()) {
            const expected = mode !== "boundary" ? raw * (1 - u.armor / 100) : [raw, 0, 0, 0][i]
            expect(u.maxHealth - u.health, `${mode} ${attack.name} ${u.name}`).toBeCloseTo(expected)
            expect(u.health).toBeGreaterThan(0)
            expect(u.shield).toBe(mode === 'boundary' && i === 2 ? 10 : 0)
            u.health = u.maxHealth
        }
    }
    for (const cause of ["frozen", "dead"]) {
        king.setPosition(0, 0)
        king.frozen = false
        targets[0].setPosition(10, 0)
        for (let i = 0; i < 120 && !boss.strike; i++) advance(20)
        const remaining = boss.strike!.remaining
        if (cause === "dead") king.health = 0
        else king.frozen = true
        advance(remaining)
        expect(boss.strike).toBeUndefined()
        expect(targets[0].health).toBe(targets[0].maxHealth)
    }
})
