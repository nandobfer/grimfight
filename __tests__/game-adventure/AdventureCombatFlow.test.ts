import { afterEach, expect, it, vi } from "vitest"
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
vi.mock("../../src/game/ui/DamageNumbers", { spy: true })
import { createCreatureScene } from "../support/creatureWorld"
import { permissive } from "../support/phaserRuntimeStub"
import { EventEmitter } from 'node:events'
import { createCombatArena } from '../support/combatArena'
import { Rukia } from '../../src/game/creature/classes/Rukia'
import { Edno } from '../../src/game/creature/classes/Edno'
import { EDNO_AEGIS_DURATION_MS } from '../../src/game/creature/classes/EdnoAegis'
import { installAnimationClock } from "../support/phaserAnimationClock"
import { AdventureCompanion } from "../../src/game/systems/Adventure/Party/AdventureCompanion"
import { CharacterRegistry } from "../../src/game/creature/CharacterRegistry"
import { MonsterRegistry } from "../../src/game/creature/monsters/MonsterRegistry"
import { AdventureEncounter } from "../../src/game/systems/Adventure/AdventureEncounter"
import { AdventureController } from "../../src/game/systems/Adventure/AdventureController"
import { pilots, training, type AimSource, type Pilot } from "../../src/game/systems/Adventure/AdventureTypes"
import { heroRange } from "../../src/game/systems/Adventure/Lobby/AdventureHeroCatalog"
import { Arrow } from "../../src/game/objects/Projectile/Arrow"
import { Fireball } from "../../src/game/objects/Projectile/Fireball"
import { Explosion } from "../../src/game/fx/Explosion"
import { LAHERCE_VOLLEY_ARROWS } from "../../src/game/creature/classes/LaherceVolley"
import { EventBus } from "../../src/game/tools/EventBus"
import { encounters } from "../../src/game/systems/Adventure/Dungeon/DungeonEncounters"
import { generate, type Config, DungeonLayout, tile } from "../../src/game/systems/Adventure/Dungeon/DungeonGenerator"
import { AdventureReplication, Participant } from "../../src/game/systems/Adventure/Multiplayer/AdventureReplication"
import type { AdventureEconomyReplication } from "../../src/game/systems/Adventure/Multiplayer/AdventureEconomyReplication"
import type { AdventureSession } from "../../src/game/systems/Adventure/Multiplayer/AdventureSession"
import type { DungeonVisibility } from "../../src/game/systems/Adventure/Dungeon/DungeonVisibility"
import type { Dranho } from "../../src/game/creature/classes/Dranho"
import type { Helyna } from "../../src/game/creature/classes/Helyna"
import { DRANHO_CHANNEL_TICK_MS } from "../../src/game/creature/classes/DranhoChannel"
import { HELYNA_TRANSFORMATION_DURATION_MS } from "../../src/game/creature/classes/HelynaForms"
import { FANDRAL_FLAME_SLASH_IMPACT_PROGRESS } from "../../src/game/creature/classes/FandralFlameSlash"
import { showDamageText } from "../../src/game/ui/DamageNumbers"
import { approachDistance } from "../../src/game/systems/Adventure/AdventureApproach"
import { Projectile } from "../../src/game/objects/Projectile/Projectile"
import { IceShard } from "../../src/game/objects/Projectile/IceShard"
import { DungeonNavigation } from "../../src/game/systems/Adventure/Dungeon/DungeonNavigation"
import { DungeonGeometry } from "../../src/game/systems/Adventure/Dungeon/DungeonGeometry"
import { AdventureEnemy } from "../../src/game/systems/Adventure/AdventureEnemy"
import { AdventureEnemySimulation } from "../../src/game/systems/Adventure/AdventureEnemySimulation"
import {pendingCombat,resumeCombat} from '../../src/game/systems/Adventure/Expedition/AdventurePendingCombat'
import {WoodlandBind,bind} from '../../src/game/objects/StatusEffect/WoodlandBind'
import {dungeons} from '../../src/game/systems/Adventure/Dungeon/DungeonThemeRegistry'

it.each(['frozen-cathedral','forgotten-forest'] as const)('leva a família à Torre só pelos papéis declarados e distribui a família real de %s',theme=>{
    const {family,boss}=dungeons[theme]
    const normal=MonsterRegistry.encounterDefinitions().map(d=>d.name)
    const bosses=MonsterRegistry.bossDefinitions().map(d=>d.name)
    for(const name of family){
        expect(MonsterRegistry.definition(name).challengeRating).toBeGreaterThan(0)
        expect(normal).toContain(name)
        expect(bosses).toContain(name)
    }
    expect(normal).not.toContain(boss)
    expect(bosses).toContain(boss)
    for(const floor of [1,3,15]){
        const config={theme,size:'large',floor,seed:186} as const
        const groups=encounters(generate(config),config,MonsterRegistry.definitions())
        expect(new Set(groups.flatMap(g=>g.members.map(m=>m.name)))).toEqual(new Set(family))
        for(const group of groups)expect(group.members.filter(m=>m.name===family[1]).length).toBeLessThanOrEqual(1)
    }
})

it.each(['root','web'] as const)('restaura %s pelo tempo restante e libera somente a última fonte',kind=>{
    const key=kind==='web'?'webbed':'rooted'
    const a=setup('maximus')
    Object.assign(a.scene,{combatClock:{nowMs:0}})
    const first=new WoodlandBind(a.hero,a.enemy,kind,600)
    first.start()
    first.update(240)
    const saved=structuredClone(pendingCombat(a.hero,new Map([[a.enemy,'caster']]),240))
    expect(saved.binds).toEqual([{user:'caster',kind,remaining:360}])
    const b=setup('maximus')
    Object.assign(b.scene,{combatClock:{nowMs:0}})
    resumeCombat(b.hero,saved,new Map([['caster',b.enemy]]))
    expect(b.hero[key]).toBe(true)
    expect(b.hero.frozen).toBe(false)
    const restored=[...b.hero.statusEffects].find(s=>s instanceof WoodlandBind)!
    const overlap=new WoodlandBind(b.hero,b.enemy,kind,700)
    overlap.start()
    restored.update(360)
    expect(restored.isActive).toBe(false)
    expect(b.hero[key]).toBe(true)
    overlap.expire()
    expect(b.hero[key]).toBe(false)
    first.expire()
})

it('protege contra nova teia no intervalo de recuperação, inclusive após retomar',()=>{
    const {hero,scene}=setup('maximus')
    const clock={nowMs:25}
    Object.assign(scene,{combatClock:clock})
    const spider=MonsterRegistry.create('forest_spider',scene)
    bind(spider,hero)
    expect(hero.webbed).toBe(true)
    const effect=[...hero.statusEffects].find(s=>s instanceof WoodlandBind)!
    clock.nowMs+=effect.duration
    effect.update(effect.duration)
    const saved=pendingCombat(hero,new Map([[spider,'caster']]),clock.nowMs)
    expect(saved.recovery).toBeGreaterThan(0)
    clock.nowMs=0
    resumeCombat(hero,saved,new Map([['caster',spider]]))
    bind(spider,hero)
    expect(hero.webbed).toBe(false)
    clock.nowMs+=saved.recovery
    bind(spider,hero)
    expect(hero.webbed).toBe(true)
})

it.each([false,true])('retoma o ataque pelo relógio real, impacto já disparado: %s',released=>{
    const world=()=>{
        const {hero,enemy,attack,anims,tick,scene,effects}=setup('laherce')
        attack.mockRestore()
        const clock=installAnimationClock(hero,[...anims.animations.values()].map(a=>({key:a.key,frames:a.frames.length})))
        Object.assign(scene,{combatClock:{get nowMs(){return clock.now}},combatProximity:{queryCircle:()=>[enemy],queryAvoidanceNeighbors:()=>[]}})
        const shots=()=>effects.filter(x=>x instanceof Arrow)
        return {hero,enemy,tick,clock,shots}
    }
    const a=world()
    a.tick()
    for(let i=0;i<300&&(i<2||released&&!a.shots().length);i++)a.clock.step(1000/60)
    const pending=structuredClone(pendingCombat(a.hero,new Map([[a.enemy,'victim']]),a.clock.now))
    expect(pending.attack).toBeDefined()
    expect(a.shots()).toHaveLength(Number(released))
    const b=world()
    b.tick()
    b.hero.anims.stop()
    resumeCombat(b.hero,pending,new Map([['victim',b.enemy]]))
    for(let i=0;i<300&&b.hero.attacking;i++)b.clock.step(1000/60)
    expect(b.hero.attacking).toBe(false)
    expect(b.shots()).toHaveLength(Number(!released))
})

it('os guardas protegidos pela porta só perseguem dentro do território e preservam a vida ao voltar',()=>{
    const {scene,hero,e}=setup('maximus')
    const clock={nowMs:0}
    Object.assign(scene,{combatClock:clock,combatProximity:{queryAvoidanceNeighbors:()=>[],invalidate:vi.fn()}})
    const config:Config={theme:'dark-dungeon',floor:1,seed:12,size:'small'}
    const map=generate(config),geo=new DungeonGeometry(map),nav=new DungeonNavigation(geo),group=new AdventureEnemySimulation()
    const plan=encounters(map,config,MonsterRegistry.normalDefinitions()).at(-1)!
    const agents=plan.members.map(spawn=>{
        const u=MonsterRegistry.create(spawn.name,scene)
        u.refreshStats();u.setPosition(spawn.origin.x,spawn.origin.y);u.health*=.5
        const agent=new AdventureEnemy(u,e,hero,nav,spawn,group)
        u.control=agent
        return agent
    })
    const before=agents.map(a=>a.actor.health)
    const step=()=>{
        clock.nowMs+=1000/60
        group.update(hero)
        for(const a of agents){
            a.decide()
            const u=a.actor
            if(u.moving)u.setPosition(u.x+u.body.velocity.x/60,u.y+u.body.velocity.y/60)
            expect(Math.hypot(u.x-a.spawn.origin.x,u.y-a.spawn.origin.y)).toBeLessThan(a.spawn.leash!+10)
        }
    }
    const d=geo.doors[map.treasure!.door!]
    hero.setPosition(d.bounds.x-16,d.bounds.y+64);hero.active=hero.visible=true
    for(let i=0;i<300;i++)step()
    expect(agents.every(a=>a.behavior.state==='patrol')).toBe(true)
    d.activate();geo.tick(Infinity,()=>{})
    hero.setPosition(d.bounds.x+120,hero.y)
    step()
    expect(agents.some(a=>a.behavior.state==='pursuit')).toBe(true)
    hero.setPosition(d.bounds.x-90,hero.y)
    for(let i=0;i<150;i++)step()
    hero.setPosition(d.bounds.x-500,hero.y)
    for(let i=0;i<700;i++)step()
    expect(agents.map(a=>a.actor.health)).toEqual(before)
    expect(agents.every(a=>a.behavior.state==='patrol')).toBe(true)
})

it("seleciona todas as espécies reais sem alterar a planta ou o sorteio de combate", () => {
    const pool = MonsterRegistry.normalDefinitions(),
        names = new Set<string>()
    const pick = vi.spyOn(Phaser.Math.RND, "pick")
    for (let seed = 0; seed < 25; seed++) {
        const c: Config = { floor: 1, size: "medium", seed, theme: "dark-dungeon" }
        const map = generate(c),
            groups = encounters(map, c, pool)
        expect(groups).toEqual(encounters(generate(c), c, pool))
        const members = groups.flatMap((g) => g.members.map((u) => u.name))
        expect(members).toContain("skeleton_archer")
        expect(members).toContain("skeleton")
        members.forEach((n) => names.add(n))
    }
    expect(pick).not.toHaveBeenCalled()
    expect([...names].sort()).toEqual(["armored_skeleton", "skeleton", "skeleton_archer", "zombie"])
})

it("o perseguidor ferido contorna a esquina e retoma a patrulha na origem", () => {
    const { scene, hero, enemy, e } = setup("laherce")
    const clock = { nowMs: 0 }
    Object.assign(scene, { combatClock: clock, combatProximity: { queryAvoidanceNeighbors: () => [] } })
    const map = new DungeonLayout(13, 9, 1)
    map.carve(1, 1, 5, 2)
    map.carve(4, 1, 2, 6)
    map.carve(4, 5, 8, 2)
    const nav = new DungeonNavigation(new DungeonGeometry(map)), group = new AdventureEnemySimulation()
    const origin = { x: 96, y: 96 }, patrol = [{ x: 160, y: 96 }]
    const ctrl = new AdventureEnemy(enemy, e, hero, nav, { id: "guard", name: enemy.name, origin, patrol, seed: 1 }, group)
    enemy.control = ctrl
    enemy.setPosition(origin.x, origin.y)
    enemy.health /= 2
    const hp = enemy.health
    Object.assign(hero, { visible: true, active: true })
    hero.setPosition(364, 96)
    const step = () => {
        clock.nowMs += 1000 / 60
        group.update(hero)
        ctrl.decide()
        const { x, y } = enemy.moving ? enemy.body.velocity : { x: 0, y: 0 }
        const next = { x: enemy.x + x / 60, y: enemy.y + y / 60 }
        expect(ctrl.clearLine(enemy, next)).toBe(true)
        enemy.setPosition(next.x, next.y)
        expect(enemy.health).toBe(hp)
    }
    step()
    expect(ctrl.behavior.state).toBe("pursuit")
    for (let i = 0; enemy.x < 288 && i < 600; i++) step()
    expect(enemy.x).toBeGreaterThanOrEqual(288)
    hero.setPosition(320, 368)
    for (let i = 0; enemy.y < 260 && i < 600; i++) step()
    expect(ctrl.clearLine(enemy, origin)).toBe(false)
    hero.setPosition(544, 352)
    expect(ctrl.clearLine(enemy, hero)).toBe(false)
    step()
    expect(ctrl.behavior.state).toBe("search")
    hero.setPosition(736, 352)
    for (let i = 0; ctrl.behavior.state === "search" && i < 600; i++) step()
    expect(ctrl.behavior.state).toBe("return")
    expect(ctrl.clearLine(enemy, origin)).toBe(false)
    for (let i = 0; ctrl.behavior.state === "return" && i < 1200; i++) step()
    expect(ctrl.behavior.state).toBe("patrol")
    expect(Math.hypot(enemy.x - origin.x, enemy.y - origin.y)).toBeLessThan(16)
})

it("o arqueiro revalida cobertura na soltura, sem cancelar flechas já disparadas", () => {
    const { scene, hero, e, effects } = setup("laherce")
    const archer = MonsterRegistry.create("skeleton_archer", scene)
    archer.refreshStats()
    archer.setPosition(220, 100)
    Object.assign(hero, { visible: true, active: true })
    Object.assign(archer, { visible: true, active: true })
    const m = new DungeonLayout(8, 4, 1)
    m.carve(1, 1, 6, 1)
    m.carve(1, 2, 1, 1)
    m.doors.push({ id: 0, gate: false, x: 128, y: 64, width: 64, height: 128 })
    const geo = new DungeonGeometry(m),
        group = new AdventureEnemySimulation()
    const ctrl = new AdventureEnemy(
        archer,
        e,
        hero,
        new DungeonNavigation(geo),
        { id: "a", name: archer.name, origin: { x: 220, y: 100 }, patrol: [], seed: 1 },
        group,
    )
    archer.control = ctrl
    archer.attacking = true
    archer.target = hero
    ctrl.behavior.state = "combat"
    expect(ctrl.canCast()).toBe(false)
    ctrl.beginAttack(hero)()
    expect(effects.some((x) => x instanceof Arrow)).toBe(false)
    geo.doors[0].activate()
    geo.tick(Infinity, () => {})
    expect(ctrl.canCast()).toBe(true)
    const release = ctrl.beginAttack(hero)
    hero.setPosition(100, 164)
    expect(Math.hypot(hero.x - archer.x, hero.y - archer.y)).toBeLessThan(archer.calculateAttackRange())
    expect(ctrl.clearLine(archer, hero)).toBe(false)
    release()
    expect(effects.some((x) => x instanceof Arrow)).toBe(false)
    hero.setPosition(100, 100)
    ctrl.beginAttack(hero)()
    archer.castAbility()
    const shots = effects.filter((x) => x instanceof Arrow)
    expect(shots).toHaveLength(2)
    group.update(hero)
    group.update({ x: 5000, y: 5000 })
    ctrl.decide()
    expect(archer.target).toBeUndefined()
    expect(shots.every((a) => !a.lifecycle.disposed)).toBe(true)
})

afterEach(() => {
    EventBus.emit("gamestate", "idle")
    vi.restoreAllMocks()
})

function addFoe(scene: ReturnType<typeof createCreatureScene>["scene"], x: number, y: number) {
    const foe = MonsterRegistry.create("skeleton", scene)
    foe.refreshStats()
    foe.setPosition(x, y)
    return Object.assign(foe, { visible: true, active: true, team: scene.enemyTeam })
}
function setup(name: Pilot, usesBoard = true) {
    const { scene, anims } = createCreatureScene({ state: "fighting" })
    if (!usesBoard) Object.defineProperty(scene, "usesBoard", { value: false })
    const hero = CharacterRegistry.create(name, scene, "hero"),
        enemy = MonsterRegistry.create("skeleton", scene)
    hero.levelUpTo(training.level)
    hero.refreshStats()
    enemy.refreshStats()
    hero.setPosition(100, 100)
    enemy.setPosition(140, 100)
    Object.assign(enemy, { visible: true, active: true })
    Object.assign(scene, {
        playerTeam: { contains: () => true, minions: {}, damageChart: { plotHealing: vi.fn() } },
        enemyTeam: { getChildren: () => [enemy], minions: { getChildren: () => [] } },
    })
    enemy.team = scene.enemyTeam
    const effects: unknown[] = []
    scene.add.existing = vi.fn((obj) => {
        effects.push(obj)
        return scene.add
    })
    const e = new AdventureEncounter("a", "p")
    const walls: { x: number; y: number; width: number; height: number }[] = []
    const ctrl = new AdventureController(hero, e, walls)
    hero.control = ctrl
    const move = vi.spyOn(hero, "moveToTarget")
    let sequence = 0
    const tick = (aimX = 1, aimY = 0, aimSource?: AimSource, moveX = -1) => {
        e.submit({ encounterId: "a", playerId: "p", sequence: ++sequence, aimX, aimY, aimSource, moveX, moveY: 0 })
        ctrl.prepare({ x: 0, y: 0, width: 600, height: 600 }, name)
        hero.update(sequence, 0)
        expect(move).not.toHaveBeenCalled()
    }
    const attack = vi.spyOn(hero, "onAnimationFrame").mockImplementation(() => {})
    const hit = () => attack.mock.calls[0][2]()
    return { hero, enemy, walls, tick, hit, attack, e, effects, anims, scene }
}
it.each(['manual', 'automático', 'companheiro'])('atinge o guarda isolado com ataque básico: %s', mode => {
    const {hero, enemy, scene, e, tick, hit} = setup('maximus')
    enemy.team = scene.enemyTeam.minions
    Object.assign(scene.enemyTeam, { getChildren: () => [] })
    Object.assign(scene.enemyTeam.minions, { getChildren: () => [enemy] })
    if (mode === 'companheiro') {
        const map = new DungeonLayout(12, 12, 1)
        map.carve(1, 1, 10, 10)
        const ai = new AdventureCompanion(hero, e, new DungeonNavigation(new DungeonGeometry(map)), 0)
        Object.assign(scene, {combatProximity: {queryCircle: () => [hero, enemy], queryAvoidanceNeighbors: () => []}})
        hero.control = ai
        ai.leader = hero
        ai.decide()
    } else tick(mode === 'manual' ? 1 : 0, 0, mode === 'manual' ? 'touch' : undefined, 0)
    expect(hero.target).toBe(enemy)
    const before = enemy.health
    hit()
    expect(enemy.health).toBeLessThan(before)
})
it.each([false, true])('consulta a mira sem solicitar cópia do grupo na decisão e no impacto (guarda: %s)', guard => {
    const { hero, enemy, scene, tick, hit } = setup('maximus')
    const team = scene.enemyTeam
    const enemies = guard ? [] : [enemy]
    const minions = guard ? [enemy] : []
    if (guard) enemy.team = team.minions
    const read = vi.spyOn(team, 'getChildren').mockReturnValue(enemies)
    vi.spyOn(team.minions, 'getChildren').mockReturnValue(minions)
    tick(0, 0, undefined, 0)
    expect(hero.target).toBe(enemy)
    hit()
    expect(read.mock.calls.some(([includeMinions]) => includeMinions)).toBe(false)
})
it('Freud ataca sozinho em todo o alcance básico e troca para o inimigo que encosta', () => {
    const {hero,enemy,scene,tick,attack}=setup('freud')
    const near=addFoe(scene,140,100)
    Object.assign(scene.enemyTeam,{getChildren:()=>[enemy]})
    enemy.x=230
    tick(-1,0,'touch')
    expect(hero.target).toBeUndefined()
    expect(attack).not.toHaveBeenCalled()
    tick(0,0)
    expect(hero.target).toBe(enemy)
    expect(attack).toHaveBeenCalledOnce()
    Object.assign(scene.enemyTeam,{getChildren:()=>[enemy,near]})
    for(const [aimX,source] of [[0,undefined],[1,'mouse'],[-1,'touch']] as const){
        tick(aimX,0,source)
        expect(hero.target).toBe(near)
    }
})
it.each(['livre','parede','afastamento'])('Freud reage ao adjacente com o toque para fora e revalida na soltura: %s', state => {
    const {hero,enemy,walls,tick,attack,hit}=setup('freud')
    const release=vi.spyOn(hero,'landAttack').mockImplementation(()=>{})
    enemy.x=230
    tick(-1,0,'touch')
    expect(attack).not.toHaveBeenCalled()
    enemy.x=140
    tick(-1,0,'touch')
    expect(hero.target).toBe(enemy)
    expect(hero.moving).toBe(true)
    if(state==='parede')walls.push({x:120,y:0,width:10,height:200})
    if(state==='afastamento')enemy.x=230
    hit();hit()
    expect(release).toHaveBeenCalledTimes(state==='livre'?1:0)
})
it.each(['mordred','dracula','fandral','rukia'] as const)('%s procura posição alternativa e recusa porta fechada antes de gastar mana',name=>{
    const {hero,scene,enemy,tick,walls}=setup(name)
    Object.assign(scene,{combatProximity:{queryCircle:()=>[],queryAvoidanceNeighbors:()=>[]}})
    enemy.x=240
    enemy.facing='left'
    walls.push({x:266,y:0,width:50,height:300})
    tick()
    expect(hero.control!.canCast()).toBe(true)
    expect(hero.control!.destination!.x).toBeLessThan(266)
    walls.push({x:180,y:0,width:10,height:300})
    hero.gainMana(hero.maxMana)
    expect(hero.mana).toBe(hero.maxMana)
    expect(hero.control!.motion!.step).toBeUndefined()
    expect(hero.x).toBe(100)
})
it('Dracula ignora presa oculta, preserva o alvo da investida na retomada e cancela ao morrer a presa',()=>{
    const {hero,scene,enemy,tick,walls}=setup('dracula')
    const hidden=MonsterRegistry.create('skeleton',scene)
    hidden.refreshStats()
    hidden.setPosition(290,100)
    Object.assign(hidden,{active:true,visible:true,health:1})
    enemy.x=210
    walls.push({x:265,y:0,width:10,height:300})
    Object.assign(scene.enemyTeam,{getChildren:()=>[hidden,enemy]})
    Object.assign(scene,{combatClock:{frameDeltaMs:10,nowMs:10},combatProximity:{invalidate:vi.fn(),queryCircle:()=>[],queryAvoidanceNeighbors:()=>[]}})
    tick()
    hero.gainMana(hero.maxMana)
    const m=hero.control!.motion!
    expect(m.step?.target).toBe(enemy)
    tick()
    const snapshot=pendingCombat(hero,new Map([[enemy,'a']]),10)
    m.stop()
    resumeCombat(hero,structuredClone(snapshot),new Map([['a',enemy]]))
    expect(m.step?.remaining).toBe(snapshot.step?.remaining)
    enemy.active=false
    tick()
    expect(hero.casting).toBe(false)
    expect(m.step).toBeUndefined()
})
it('Rukia conserva onHit sem gerar mana até terminar o retorno', () => {
    const {hero, enemy, scene, tick} = setup('rukia')
    Object.assign(scene, {events: new EventEmitter(), combatClock: {frameDeltaMs: 16, nowMs: 0},
        combatProximity: {invalidate: vi.fn(), queryCircle: () => [], queryAvoidanceNeighbors: () => []}})
    enemy.health = enemy.maxHealth = 10000
    hero.manaPerSecond = 0
    tick()
    hero.gainMana(hero.maxMana)
    const motion = hero.control!.motion!
    const hits: number[] = []
    hero.on('afterAttack', () => {
        expect(hero.manaLocked).toBe(true)
        hits.push(hero.mana)
    })
    for (let i = 0; i < 200 && motion.step?.count; i++) tick()
    expect(hits).toEqual(Array(Rukia.abilityAttacksCount).fill(0))
    expect(motion.step?.count).toBe(0)
    expect(hero.manaLocked).toBe(true)
    for (let i = 0; i < 200 && motion.step; i++) tick()
    expect(motion.step).toBeUndefined()
    expect(hero.mana).toBe(0)
    expect(hero.manaLocked).toBe(false)
    hero.gainMana(hero.manaPerAttack)
    expect(hero.mana).toBeGreaterThan(0)
})

it('Ymir retoma o relógio do clipe sem repetir a Nova e uma onda isolada não trava a unidade', () => {
    const world = () => {
        const {hero, anims, scene} = setup('ymir')
        Object.assign(scene, {events: new EventEmitter(), roundLifetime: undefined})
        const clock = installAnimationClock(hero, [...anims.animations.values()].map(a => ({key:a.key,frames:a.frames.length})))
        const save = () => structuredClone(pendingCombat(hero, new Map(), clock.now))
        return {hero, clock, save}
    }
    const a = world()
    a.hero.castAbility()
    const duration = a.clock.state.currentAnim!.duration
    a.clock.step(duration * 0.45)
    const b = world()
    resumeCombat(b.hero, a.save(), new Map())
    expect(b.save().waves).toHaveLength(1)
    expect(b.save().novaCast).toEqual(a.save().novaCast)
    for (let i = 0; a.hero.casting && i < 200; i++) {
        expect(b.hero.casting && b.hero.moveLocked).toBe(true)
        a.clock.step(10)
        b.clock.step(10)
    }
    expect(b.hero.casting || b.hero.moveLocked).toBe(false)
    const c = world()
    resumeCombat(c.hero, b.save(), new Map())
    expect(c.save().waves).toHaveLength(1)
    expect(c.hero.casting || c.hero.moveLocked).toBe(false)
})

it.each([true, false])('Edno consome primeiro a Égide e preserva o escudo aliado na expiração, retomada: %s', resume => {
    const world = () => {
        const {scene, addPlayer, addEnemy} = createCombatArena()
        Object.defineProperty(scene, 'usesBoard', {value:false})
        Object.assign(scene, {events:new EventEmitter(), combatClock:undefined})
        const hero = addPlayer(new Edno(scene, 'guard'))
        hero.control = new AdventureController(hero, new AdventureEncounter('a','p'), [])
        const enemy = addEnemy(MonsterRegistry.create('skeleton',scene))
        return {scene, hero, enemy}
    }
    const a = world()
    const ally = a.hero.maxHealth / 20
    if (resume) a.hero.gainShield(ally)
    a.hero.castAbility()
    const grant = a.hero.shield - (resume ? ally : 0)
    if (!resume) a.hero.gainShield(ally)
    a.hero.takeDamage(grant / 4,a.enemy,'normal')
    a.hero.takeDamage(grant / 4,a.enemy,'normal')
    const saved = structuredClone(pendingCombat(a.hero,new Map(),0))
    expect(saved.aegis!.shield).toBeGreaterThan(0)
    expect(saved.aegis!.shield).toBeLessThan(grant)
    expect(saved.aegis!.shield).toBeCloseTo(a.hero.shield - ally)
    const b = resume ? world() : a
    if (resume) {
        b.hero.shield = a.hero.shield
        resumeCombat(b.hero,saved,new Map())
    }
    b.scene.events.emit('update',0,EDNO_AEGIS_DURATION_MS - 1)
    expect(b.hero.manaLocked).toBe(true)
    b.scene.events.emit('update',0,1)
    expect(b.hero.shield).toBeCloseTo(ally)
    expect(b.hero.manaLocked).toBe(false)
})

it('Rukia interrompida durante ida ou retorno solta o controle e a mana',()=>{
    const {hero,enemy}=setup('rukia')
    for(const count of [1,0]){
        hero.control!.motion!.start(enemy,{x:120,y:100},count)
        expect(hero.manaLocked).toBe(true)
        hero.emit('frozen')
        expect(hero.casting||hero.manaLocked).toBe(false)
        expect(hero.control!.motion!.step).toBeUndefined()
    }
})
it('Frank só incrementa o ciclo no impacto e conserva o contador ao retomar',()=>{
    const {hero,tick,hit,enemy}=setup('frank')
    vi.spyOn(hero,'onAttackLand').mockImplementation(()=>{})
    const capture=()=>pendingCombat(hero,new Map([[enemy,'target']]),0)
    tick()
    expect(capture().attacks).toBe(0)
    hit();hit()
    const s=capture()
    expect(s.attacks).toBe(1)
    const other=setup('frank').hero
    resumeCombat(other,s,new Map())
    expect(pendingCombat(other,new Map(),0).attacks).toBe(s.attacks)
})
it.each([false, true])("esquiva com animação real: flecha já lançada = %s", launched => {
    const { hero, enemy, anims, scene, effects, attack, e } = setup("laherce")
    attack.mockRestore()
    const map = new DungeonLayout(12, 12, 1)
    map.carve(1, 1, 10, 10)
    const ai = new AdventureCompanion(hero, e, new DungeonNavigation(new DungeonGeometry(map)), 0)
    const clock = installAnimationClock(hero, [...anims.animations.values()].map(a => ({key:a.key,frames:a.frames.length})))
    Object.assign(scene, { combatClock: { get nowMs() {return clock.now} }, combatProximity: { queryCircle:()=>[enemy], queryAvoidanceNeighbors:()=>[] } })
    hero.control = ai
    ai.leader = hero
    const arrows = () => effects.filter((f): f is Arrow => f instanceof Arrow)
    ai.decide()
    expect(hero.attacking).toBe(true)
    if (launched) while (!arrows().length && clock.now < 5000) clock.step(1000/60)
    const origin = {x:hero.x,y:hero.y}
    ai.warn({kind:0,origin,angle:0,points:[origin],length:0,radius:30,remaining:500,duration:500})
    ai.decide()
    expect(hero.attacking).toBe(false)
    expect(ai.state).toBe("Esquivando")
    for(let i=0;i<120;i++) clock.step(1000/60)
    expect(arrows()).toHaveLength(Number(launched))
    if(launched) {
        expect(arrows()[0].active).toBe(true)
        arrows()[0].destroy()
    }
})

const basicAttackers=pilots.filter(name=>name!=='dranho'&&name!=='saulo')
it.each(['saulo','dranho'] as const)('%s never begins a basic attack while retreating',name=>{
    const {hero,tick}=setup(name)
    const attack=vi.spyOn(hero,'startAttack')
    tick()
    expect(attack).not.toHaveBeenCalled()
    expect(hero.attacking).toBeFalsy()
})
it.each(basicAttackers)("%s keeps impact and completion time on the Phaser clock while turning", (name) => {
    function timeline(turn: boolean) {
        const { hero, anims, attack, tick } = setup(name)
        attack.mockRestore()
        const clock = installAnimationClock(
            hero,
            [...anims.animations.values()].map((a) => ({ key: a.key, frames: a.frames.length })),
        )
        const impacts: number[] = []
        vi.spyOn(hero, "landAttack").mockImplementation(() => {
            impacts.push(clock.now)
        })
        tick()
        const step = 1000 / 60
        while (hero.attacking && clock.now < 10000) {
            clock.step(step)
            if (turn && hero.attacking) {
                tick(0, 1)
                expect(clock.state.currentAnim?.key).toMatch(/-down$/)
                tick(1, 0)
            }
        }
        expect(hero.attacking).toBe(false)
        expect(impacts).toHaveLength(1)
        return { impacts, end: clock.now }
    }
    expect(timeline(true)).toEqual(timeline(false))
})
it.each(["laherce", "megumin"] as const)("%s sweeps a skipped wall on worldstep and releases its listener", (name) => {
    const { scene, tick, hit, effects, walls } = setup(name)
    const world = new runtime.Events.EventEmitter()
    Object.defineProperty(scene, "usesBoard", { value: false })
    Object.assign(scene, { physics: Object.assign(scene.physics, { world }) })
    tick()
    hit()
    const shot = effects.find((f) => f instanceof Arrow || f instanceof Fireball) as Arrow | Fireball
    const wall = vi.spyOn(shot, "onHitWall")
    walls.push({ x: 120, y: 95, width: 2, height: 10 })
    const fx = vi.spyOn(scene, "onHitFx")
    Object.assign(shot.body, {
        prevFrame: { x: 100, y: 99 },
        prev: { x: 110, y: 99 },
        position: { x: 140, y: 99 },
        width: 2,
        height: 2,
        isCircle: false,
    })
    expect(world.listenerCount("worldstep")).toBe(1)
    expect([shot.active, shot.x, shot.y, shot.startX, shot.startY]).toEqual([true, 100, 100, 100, 100])
    world.emit("worldstep")
    expect(wall).toHaveBeenCalledOnce()
    expect(fx).toHaveBeenCalledWith(shot.damageType, 120, 100)
    expect([shot.x, shot.y]).toEqual([118, 100])
    shot.destroy()
    expect(world.listenerCount("worldstep")).toBe(0)
})
it("explosion skips primary and covered enemies; an exposed victim can be hit once", () => {
    const { scene, hero, enemy, walls } = setup("megumin")
    const other = MonsterRegistry.create("skeleton", scene)
    other.setPosition(175, 100)
    const primary = vi.spyOn(enemy, "takeDamage"),
        secondary = vi.spyOn(other, "takeDamage").mockReturnValue(0)
    Object.assign(enemy, { team: {} })
    const overlap = vi.fn()
    Object.assign(scene, { physics: { add: { existing: vi.fn(), overlap } } })
    new Explosion(hero, enemy, hero.abilityPower)
    const callback = overlap.mock.calls[0][2]
    callback(null, enemy)
    expect(primary).not.toHaveBeenCalled()
    walls.push({ x: 150, y: 90, width: 5, height: 20 })
    callback(null, other)
    expect(secondary).not.toHaveBeenCalled()
    walls.length = 0
    callback(null, other)
    callback(null, other)
    expect(secondary).toHaveBeenCalledOnce()
})
it.each(basicAttackers)("%s attacks while retreating, keeps one action when turning and lands once", (name) => {
    const { hero, tick, hit, attack, effects } = setup(name)
    const velocity = vi.spyOn(hero, "setVelocity"),
        land = vi.spyOn(hero, "landAttack")
    if (name !== 'laherce' && name !== 'megumin') land.mockImplementation(()=>{})
    tick()
    expect(hero.attacking).toBe(true)
    expect(velocity.mock.calls.at(-1)?.[0]).toBeLessThan(0)
    tick(0, -1)
    expect(hero.facing).toBe("up")
    tick()
    hit()
    tick(0, 1)
    hit()
    expect(attack).toHaveBeenCalledOnce()
    expect(land).toHaveBeenCalledOnce()
    if (name === 'laherce'||name==='megumin') expect(effects.filter((f) => f instanceof (name === "laherce" ? Arrow : Fireball))).toHaveLength(1)
})
it.each(["dead", "wall", "hidden", "range", "turn", "freeze", "lock", "end"])("rejects stale impact: %s", (reason) => {
    const { hero, enemy, tick, hit, walls, e } = setup("laherce")
    const land = vi.spyOn(hero, "landAttack")
    tick()
    if (reason === "dead") enemy.health = 0
    if (reason === "wall") walls.push({ x: 110, y: 90, width: 10, height: 20 })
    if (reason === "hidden") enemy.visible = false
    if (reason === "range") enemy.x = hero.x + hero.calculateAttackRange() + 1
    if (reason === "turn") tick(-1)
    if (reason === "freeze") hero.frozen = true
    if (reason === "lock") hero.attackLocked = true
    if (reason === "end") e.finish(true)
    hit()
    expect(land).not.toHaveBeenCalled()
})
it.each(["laherce", "megumin"] as const)("%s holds full mana and casts the registered ability after reacquisition", (name) => {
    const { hero, enemy, tick, effects } = setup(name)
    if (name === "megumin") expect(hero.mana).toBeGreaterThan(0)
    vi.spyOn(enemy, "takeDamage").mockReturnValue(0)
    tick(-1, 0, "touch")
    hero.gainMana(hero.maxMana)
    expect(hero.mana).toBe(hero.maxMana)
    hero.frozen = true
    tick()
    expect(hero.mana).toBe(hero.maxMana)
    hero.frozen = false
    tick()
    expect(hero.mana).toBe(0)
    if (name === "laherce") expect(effects.filter((f) => f instanceof Arrow)).toHaveLength(LAHERCE_VOLLEY_ARROWS)
    else expect(effects.filter((f) => f instanceof Explosion)).toHaveLength(1)
})
it("Maximus raises his shield with no target and respects the resource lock", () => {
    const { hero, tick } = setup("maximus")
    tick(0)
    hero.gainMana(hero.maxMana)
    expect(hero.shield).toBeGreaterThan(0)
    hero.gainMana(hero.maxMana)
    expect(hero.mana).toBe(0)
    hero.emit("shield-broken")
    expect(hero.manaLocked).toBe(false)
})
it("can aim while rooted and can move while disarmed", () => {
    const { hero, tick, attack } = setup("laherce")
    const velocity = vi.spyOn(hero, "setVelocity")
    hero.attackLocked = true
    tick()
    expect(velocity.mock.calls.at(-1)?.[0]).toBeLessThan(0)
    expect(attack).not.toHaveBeenCalled()
    hero.attackLocked = false
    hero.moveLocked = true
    tick()
    expect(Math.abs(velocity.mock.calls.at(-1)?.[0] ?? NaN)).toBe(0)
    expect(attack).toHaveBeenCalledOnce()
})

it("does not transfer a wind-up to the replacement target and rejects obsolete callbacks", () => {
    const { hero, tick, hit, enemy, scene } = setup("maximus")
    const replacement = MonsterRegistry.create("skeleton", scene)
    replacement.refreshStats()
    replacement.setPosition(130, 100)
    const landed: string[] = []
    vi.spyOn(hero, "landAttack").mockImplementation(() => {
        landed.push(hero.target!.id)
    })
    tick()
    hero.target = replacement
    hit()
    expect(landed).toEqual([enemy.id])
    expect(hero.target).toBe(replacement)
    const old = hero.control!.beginAttack(enemy)
    const next = hero.control!.beginAttack(replacement)
    old()
    next()
    next()
    expect(landed).toEqual([enemy.id, replacement.id])
})

const meleeOf = (name: Pilot) => heroRange(CharacterRegistry.definition(name).profile.baseAttackRange) === "melee"
const autoHeroes = ["maximus", "laherce", "megumin"] as const
it.each(
    autoHeroes.flatMap((name) =>
        (
            [
                ["sem mira", 0, 0, undefined, true],
                ["mira no inimigo", 1, 0, undefined, true],
                ["mira do toque no inimigo", 1, 0, "touch", true],
                ["mouse para fora", -1, 0, "mouse", true],
                ["toque para fora", -1, 0, "touch", false],
            ] as const
        ).map((row) => [name, ...row] as const),
    ),
)("%s com %s no alcance, caminhando para o lado oposto", (name, _, aimX, aimY, source, strikes) => {
    const { hero, enemy, tick, attack } = setup(name)
    const velocity = vi.spyOn(hero, "setVelocity")
    tick(aimX, aimY, source)
    expect(hero.target).toBe(strikes ? enemy : undefined)
    expect(attack).toHaveBeenCalledTimes(Number(strikes))
    expect(hero.attacking).toBe(strikes)
    expect(velocity.mock.calls.at(-1)?.[0]).toBeLessThan(0)
    if (strikes) expect(hero.facing).toBe("right")
    if (!strikes) {
        tick(0, 0, "touch")
        expect(hero.target).toBe(enemy)
        expect(attack).toHaveBeenCalledOnce()
    }
})
it.each(autoHeroes.flatMap((name) => ([[0, 0, undefined], [-1, 0, "mouse"]] as const).map((row) => [name, ...row] as const)))(
    "%s sem inimigo no alcance não ataca nem persegue: %s",
    (name, aimX, aimY, source) => {
        const { hero, enemy, tick, attack } = setup(name)
        const velocity = vi.spyOn(hero, "setVelocity")
        enemy.x = 100 + hero.calculateAttackRange() + 1
        tick(aimX, aimY, source, 0)
        expect(hero.target).toBeUndefined()
        expect(attack).not.toHaveBeenCalled()
        expect(velocity.mock.calls.every(([x, y]) => !x && !y)).toBe(true)
        enemy.x = 100 + hero.calculateAttackRange()
        tick(aimX, aimY, source, 0)
        expect(hero.target).toBe(enemy)
        expect(velocity.mock.calls.every(([x, y]) => !x && !y)).toBe(true)
    },
)
// Saulo and Dranho have no basic attack.
it.each(basicAttackers)("%s ataca sozinho e mantém o golpe da classificação original", (name) => {
    const { hero, enemy, tick, attack, hit, effects } = setup(name)
    tick(0, 0)
    expect(hero.target).toBe(enemy)
    expect(attack).toHaveBeenCalledOnce()
    expect(hero.facing).toBe("right")
    // Three classes shoot without a Projectile: Zairon strikes the target directly, Robilton moves a zone and Maricuri lobs a flask.
    const thrown = { robilton: "launchGravityArrow", maricuri: "throwFlask" }[name as string]
    const special = thrown ? vi.spyOn(hero as unknown as Record<string, () => void>, thrown).mockImplementation(() => {}) : undefined
    if (name === "vania") vi.spyOn(hero as unknown as { flashCrossbow(): void }, "flashCrossbow").mockImplementation(() => {})
    const before = enemy.health
    hit()
    const shots = effects.filter((x) => x instanceof Projectile)
    if (meleeOf(name)) {
        expect(hero.calculateAttackRange()).toBeLessThanOrEqual(tile * Math.max(1, hero.scale))
        expect(shots).toHaveLength(0)
    } else if (name === "zairon") expect(enemy.health).toBeLessThan(before)
    else if (special) expect(special).toHaveBeenCalledOnce()
    else expect(shots.length).toBeGreaterThan(0)
})
it.each(["maximus", "laherce"] as const)("%s: o alvo automático persiste enquanto válido e cede ao alvo da mira", (name) => {
    const { hero, enemy, scene, tick, walls } = setup(name)
    const other = MonsterRegistry.create("skeleton", scene)
    other.refreshStats()
    other.setPosition(100, 140)
    Object.assign(other, { visible: true, active: true })
    Object.assign(scene.enemyTeam, { getChildren: () => [other, enemy] })
    enemy.x = 130
    tick(0, 0)
    expect(hero.target).toBe(enemy)
    enemy.x = 138
    other.y = 120
    tick(0, 0)
    expect(hero.target).toBe(enemy)
    tick(-1, 0, "mouse")
    expect(hero.target).toBe(enemy)
    tick(0, 1, "touch")
    expect(hero.target).toBe(other)
    tick(0, 0)
    expect(hero.target).toBe(other)
    walls.push({ x: 90, y: 108, width: 20, height: 4 })
    tick(0, 0)
    expect(hero.target).toBe(enemy)
    enemy.health = 0
    tick(0, 0)
    expect(hero.target).toBeUndefined()
})
it.each([
    ["mouse para fora", -1, 0, "mouse", 1],
    ["toque para fora", -1, 0, "touch", 0],
    ["sem mira", 0, 0, undefined, 1],
] as const)("a soltura automática revalida a vítima: %s", (_, aimX, aimY, source, landed) => {
    for (const name of ["maximus", "laherce"] as const) {
        const { hero, tick, hit } = setup(name)
        const release = vi.spyOn(hero, "landAttack").mockImplementation(() => {})
        tick(0, 0)
        tick(aimX, aimY, source)
        hit()
        hit()
        expect(release).toHaveBeenCalledTimes(landed)
    }
})
it("a soltura descarta o golpe automático quando a vítima sai do alcance", () => {
    const { hero, enemy, tick, hit } = setup("maximus")
    const release = vi.spyOn(hero, "landAttack").mockImplementation(() => {})
    tick(0, 0)
    enemy.x = 100 + hero.calculateAttackRange() + 1
    hit()
    expect(release).not.toHaveBeenCalled()
})
it.each([
    ["sem mira", 0, 0, undefined, true],
    ["mouse para fora", -1, 0, "mouse", true],
    ["toque para fora", -1, 0, "touch", false],
] as const)("o golpe automático tira vida da vítima pelo herói: %s", (_, aimX, aimY, source, damaged) => {
    const { hero, enemy, tick, hit } = setup("maximus")
    const taken = vi.fn()
    enemy.on("damage-taken", taken)
    const before = enemy.health
    tick(0, 0, undefined, 0)
    tick(aimX, aimY, source, 0)
    hit()
    expect(enemy.health < before).toBe(damaged)
    if (damaged) expect(taken.mock.calls.every(([amount, from]) => amount > 0 && from === hero)).toBe(true)
    else expect(taken).not.toHaveBeenCalled()
})
it.each(["maximus", "laherce"] as const)("%s: o golpe pendente não acerta o alvo antigo nem passa ao novo quando o mouse escolhe outro inimigo", (name) => {
    const { hero, enemy, scene, tick, hit } = setup(name)
    const other = MonsterRegistry.create("skeleton", scene)
    other.refreshStats()
    other.setPosition(60, 100)
    Object.assign(other, { visible: true, active: true })
    Object.assign(scene.enemyTeam, { getChildren: () => [enemy, other] })
    const release = vi.spyOn(hero, "landAttack").mockImplementation(() => {})
    tick(1, 0, "mouse", 0)
    expect(hero.target).toBe(enemy)
    expect(hero.attacking).toBe(true)
    tick(-1, 0, "mouse", 0)
    expect(hero.target).toBe(other)
    expect(hero.facing).toBe("left")
    hit()
    hit()
    expect(release).not.toHaveBeenCalled()
})
it("Saulo sem mira não recebe alvo automático e Toxic Overdrive só provoca o alvo da mira", () => {
    const { hero, enemy, tick, attack } = setup("saulo")
    const taunt = vi.spyOn(hero, "taunt").mockImplementation(() => {})
    for (const [aimX, source] of [[0, undefined], [-1, "mouse"]] as const) {
        tick(aimX, 0, source, 0)
        expect(hero.target).toBeUndefined()
        hero.castAbility()
        expect(taunt).not.toHaveBeenCalled()
    }
    tick(1, 0, "mouse", 0)
    expect(hero.target).toBe(enemy)
    hero.castAbility()
    expect(taunt).toHaveBeenCalledWith(enemy)
    expect(attack).not.toHaveBeenCalled()
})
it.each(["mordred", "dracula", "fandral", "rukia"] as const)("%s só conjura sozinho contra quem está no alcance básico", (name) => {
    const { hero, scene, enemy, tick } = setup(name)
    Object.assign(scene, { combatProximity: { invalidate: vi.fn(), queryCircle: () => [], queryAvoidanceNeighbors: () => [] } })
    const far = MonsterRegistry.create("skeleton", scene)
    far.refreshStats()
    far.setPosition(240, 100)
    Object.assign(far, { visible: true, active: true })
    Object.assign(scene.enemyTeam, { getChildren: () => [far] })
    enemy.active = false
    tick(0, 0)
    expect(hero.control!.canCast()).toBe(false)
    tick(-1, 0, "mouse")
    expect(hero.control!.canCast()).toBe(false)
    tick(1, 0, "mouse")
    expect(hero.control!.canCast()).toBe(true)
    expect(hero.target).toBe(far)
    enemy.active = true
    Object.assign(scene.enemyTeam, { getChildren: () => [far, enemy] })
    tick(0, 0)
    expect(hero.control!.canCast()).toBe(true)
    expect(hero.target).toBe(enemy)
})
it("Chichi libera a habilidade pelo alvo automático; Maximus segue sem alvo", () => {
    expect(meleeOf("chichi")).toBe(true)
    const chichi = setup("chichi")
    Object.assign(chichi.scene, { combatProximity: { invalidate: vi.fn(), queryCircle: () => [], queryAvoidanceNeighbors: () => [] } })
    chichi.tick(-1, 0, "touch")
    expect(chichi.hero.control!.canCast()).toBe(false)
    chichi.tick(0, 0)
    expect(chichi.hero.target).toBe(chichi.enemy)
    expect(chichi.hero.control!.canCast()).toBe(true)
    const maximus = setup("maximus")
    maximus.enemy.x = 500
    maximus.tick(0, 0)
    expect(maximus.hero.control!.canCast()).toBe(true)
})
it.each(["maximus", "laherce"] as const)("%s: painel aberto ou comando ausente bloqueiam o automático e o golpe pendente", (name) => {
    const { hero, tick, attack, hit, e } = setup(name)
    const ctrl = hero.control as AdventureController
    ctrl.browsing = true
    tick(0, 0)
    expect(attack).not.toHaveBeenCalled()
    expect(hero.target).toBeUndefined()
    ctrl.browsing = false
    e.toggle()
    ctrl.prepare({ x: 0, y: 0, width: 600, height: 600 }, name)
    hero.update(0, 0)
    expect(hero.target).toBeUndefined()
    expect(attack).not.toHaveBeenCalled()
    e.toggle()
    const release = vi.spyOn(hero, "landAttack")
    tick(0, 0)
    expect(attack).toHaveBeenCalledOnce()
    ctrl.browsing = true
    tick(0, 0)
    hit()
    expect(release).not.toHaveBeenCalled()
})
it.each(["dead", "wall", "hidden", "range", "untargetable"])("a soltura automática de Laherce descarta a vítima: %s", (reason) => {
    const { hero, enemy, tick, hit, walls, effects } = setup("laherce")
    tick(0, 0)
    expect(hero.attacking).toBe(true)
    if (reason === "dead") enemy.health = 0
    if (reason === "wall") walls.push({ x: 110, y: 90, width: 10, height: 20 })
    if (reason === "hidden") enemy.visible = false
    if (reason === "range") enemy.x = hero.x + hero.calculateAttackRange() + 1
    if (reason === "untargetable") enemy.canBeTargeted = false
    hit()
    expect(effects.some((x) => x instanceof Arrow)).toBe(false)
    tick(0, 0)
    expect(hero.target).toBeUndefined()
})
it("Laherce não ataca sozinho fora da tela nem por porta fechada, e ataca quando ela abre", () => {
    const { hero, enemy, attack, e } = setup("laherce")
    const map = new DungeonLayout(8, 4, 1)
    map.carve(1, 1, 6, 1)
    map.doors.push({ id: 0, gate: false, x: 128, y: 64, width: 64, height: 128 })
    const geo = new DungeonGeometry(map)
    const ctrl = new AdventureController(hero, e, geo)
    hero.control = ctrl
    enemy.x = 220
    let sequence = 0
    const step = (width: number) => {
        e.submit({ encounterId: "a", playerId: "p", sequence: ++sequence, aimX: 0, aimY: 0, moveX: 0, moveY: 0 })
        ctrl.prepare({ x: 0, y: 0, width, height: 600 }, "laherce")
        hero.update(sequence, 0)
    }
    step(600)
    expect(hero.target).toBeUndefined()
    geo.doors[0].activate()
    geo.tick(Infinity, () => {})
    step(200)
    expect(hero.target).toBeUndefined()
    expect(attack).not.toHaveBeenCalled()
    step(600)
    expect(hero.target).toBe(enemy)
    expect(attack).toHaveBeenCalledOnce()
})
it("Laherce atinge sozinho o guarda isolado, uma única vez, e a flecha em voo ignora a mira nova", () => {
    const { hero, enemy, scene, tick, hit, effects } = setup("laherce")
    const overlap = vi.fn((..._: unknown[]) => ({ destroy: vi.fn() }))
    Object.assign(scene, { physics: permissive({ add: permissive({ overlap }) }) })
    enemy.team = scene.enemyTeam.minions
    Object.assign(scene.enemyTeam, { getChildren: () => [] })
    Object.assign(scene.enemyTeam.minions, { getChildren: () => [enemy] })
    const taken = vi.fn()
    enemy.on("damage-taken", taken)
    const before = enemy.health
    tick(0, 0, undefined, 0)
    expect(hero.target).toBe(enemy)
    hit()
    hit()
    const arrows = effects.filter((x): x is Arrow => x instanceof Arrow)
    expect(arrows).toHaveLength(1)
    const [arrow] = arrows
    const course = [arrow.rotation, arrow.x, arrow.y]
    tick(-1, 0, "touch", 0)
    expect(hero.target).toBeUndefined()
    expect(arrow.active).toBe(true)
    expect([arrow.rotation, arrow.x, arrow.y]).toEqual(course)
    const contact = overlap.mock.calls.find(([a, b]) => a === arrow && b === scene.enemyTeam.minions)
    Object.assign(arrow.body, { prevFrame: { x: 100, y: 100 }, prev: { x: 100, y: 100 }, position: { x: enemy.x, y: enemy.y } })
    const land = contact![2] as (a: unknown, b: unknown) => void
    land(arrow, enemy)
    const after = enemy.health
    land(arrow, enemy)
    expect(after).toBeLessThan(before)
    expect(enemy.health).toBe(after)
    expect(taken.mock.calls.every(([amount, from]) => amount > 0 && from === hero)).toBe(true)
})
it.each(["laherce", "megumin"] as const)("%s guarda a mana cheia sem vítima e conjura pelo alvo automático", (name) => {
    const { hero, enemy, tick, effects } = setup(name)
    vi.spyOn(enemy, "takeDamage").mockReturnValue(0)
    enemy.x = 100 + hero.calculateAttackRange() + 1
    tick(0, 0)
    hero.gainMana(hero.maxMana)
    expect(hero.mana).toBe(hero.maxMana)
    enemy.x = 140
    tick(0, 0)
    expect(hero.mana).toBe(0)
    if (name === "laherce") expect(effects.filter((f) => f instanceof Arrow)).toHaveLength(LAHERCE_VOLLEY_ARROWS)
    else expect(effects.filter((f) => f instanceof Explosion)).toHaveLength(1)
})
it("Dranho causa dano sozinho parado, para ao andar, com o toque para fora ou sem visão e recomeça o pulso ao trocar de alvo", () => {
    const { hero, enemy, scene, tick, attack, walls } = setup("dranho", false)
    const other = addFoe(scene, 100, 160)
    Object.assign(scene.enemyTeam, { getChildren: () => [enemy, other] })
    Object.assign(hero, { team: { getChildren: () => [hero] } })
    for (const foe of [enemy, other]) Object.assign(foe, { maxHealth: 1e6, health: 1e6 })
    const channel = (hero as Dranho).channel
    const text = vi.mocked(showDamageText)
    const period = DRANHO_CHANNEL_TICK_MS
    /** Advances the real channel and checks which enemy, if any, took one pulse from Dranho with its damage number. */
    const pulse = (delta: number, victim: typeof enemy | undefined, aim: Parameters<typeof tick>) => {
        const before = [enemy.health, other.health]
        const taken = vi.fn()
        for (const foe of [enemy, other]) foe.on("damage-taken", taken)
        text.mockClear()
        const update = hero.update.bind(hero)
        vi.spyOn(hero, "update").mockImplementationOnce((time) => update(time, delta))
        tick(...aim)
        for (const foe of [enemy, other]) foe.off("damage-taken", taken)
        const lost = [before[0] - enemy.health, before[1] - other.health]
        for (const [i, foe] of [enemy, other].entries())
            if (foe === victim) expect(lost[i]).toBeGreaterThan(0)
            else expect(lost[i]).toBe(0)
        expect(taken).toHaveBeenCalledTimes(Number(!!victim))
        expect(text).toHaveBeenCalledTimes(Number(!!victim))
        if (!victim) return
        const dealt = Math.max(...lost)
        expect(taken).toHaveBeenCalledWith(expect.closeTo(dealt), hero)
        expect(text).toHaveBeenCalledWith(scene, victim.x, victim.y, Math.round(dealt), expect.objectContaining({ type: "dark" }))
    }
    const still: Parameters<typeof tick> = [0, 0, undefined, 0]
    const mouseAway: Parameters<typeof tick> = [-1, 0, "mouse", 0]
    const atOther: Parameters<typeof tick> = [0, 1, "mouse", 0]
    const touchAway: Parameters<typeof tick> = [-1, 0, "touch", 0]

    pulse(period, enemy, still)
    expect(hero.target).toBe(enemy)
    expect(hero.moveLocked).toBe(true)
    pulse(period / 2, undefined, mouseAway)
    pulse(period / 2, enemy, mouseAway)

    pulse(period / 2, undefined, still)
    const velocity = vi.spyOn(hero, "setVelocity")
    pulse(period, undefined, [0, 0])
    expect(channel.target).toBeUndefined()
    expect(hero.moveLocked).toBe(false)
    expect(velocity.mock.calls.at(-1)?.[0]).toBeLessThan(0)

    pulse(period / 2, undefined, still)
    pulse(period / 2, undefined, atOther)
    expect(channel.target).toBe(other)
    pulse(period / 2, other, atOther)

    pulse(period / 2, undefined, atOther)
    pulse(period, undefined, touchAway)
    expect(hero.target).toBeUndefined()
    expect(channel.target).toBeUndefined()

    pulse(period / 2, undefined, still)
    walls.push({ x: 110, y: 90, width: 10, height: 20 }, { x: 90, y: 120, width: 20, height: 10 })
    pulse(period, undefined, still)
    expect(channel.target).toBeUndefined()
    walls.length = 0
    pulse(period / 2, undefined, still)
    pulse(period / 2, enemy, still)
    expect(attack).not.toHaveBeenCalled()
})
/** Flies a released arrow along its own heading to the enemy's distance and fires the collider it registered. */
function landArrow(arrow: Arrow, enemy: Creature, scene: Game, overlap: ReturnType<typeof vi.fn>) {
    const { x, y } = arrow
    const gap = Math.hypot(enemy.x - x, enemy.y - y)
    const position = { x: x + Math.cos(arrow.rotation) * gap, y: y + Math.sin(arrow.rotation) * gap }
    expect(position.x).toBeCloseTo(enemy.x)
    expect(position.y).toBeCloseTo(enemy.y)
    Object.assign(arrow.body, { prevFrame: { x, y }, prev: { x, y }, position, width: 2, height: 2, isCircle: false })
    ;(overlap.mock.calls.find(([a, b]) => a === arrow && b === scene.enemyTeam)![2] as (a: unknown, b: unknown) => void)(arrow, enemy)
}
it.each([
    ["back", "human"],
    ["front", "bear"],
    ["middle", "cat"],
] as const)("Helyna na postura %s dispara sozinha como humana e, ao conjurar, ataca no alcance da forma %s", (stance, form) => {
    const { hero, enemy, scene, tick, hit, attack, effects } = setup("helyna")
    type Counter = { onUpdate(t: { getValue(): number }): void; onComplete(): void; onStop(): void }
    const counters: Counter[] = []
    const timers: { ms: number; done(): void }[] = []
    const overlap = vi.fn((..._: unknown[]) => ({ destroy: vi.fn() }))
    Object.assign(scene, {
        events: new runtime.Events.EventEmitter(),
        physics: permissive({ add: permissive({ overlap }) }),
        children: { list: [] },
        time: permissive({
            delayedCall: (ms: number, done: () => void) => {
                timers.push({ ms, done })
                return { getRemaining: () => ms, remove() {} }
            },
        }),
        combatProximity: { queryCircle: () => [], invalidate() {} },
        combatClock: { frameDeltaMs: 1000 },
        tweens: permissive({
            addCounter: (counter: Counter) => {
                counters.push(counter)
                return { stop: counter.onStop }
            },
        }),
    })
    const u = hero as Helyna
    Object.assign(u, { team: { getChildren: () => [u] } })
    Object.assign(enemy, { maxHealth: 1e6, health: 1e6 })
    u.stance = stance
    const shots = () => effects.filter((x): x is Arrow => x instanceof Arrow)
    const arrows = () => shots().length
    const place = (gap: number) => {
        enemy.setPosition(u.x + gap, u.y)
        Object.assign(enemy.body, { x: enemy.x - 16, y: enemy.y - 16, width: 32, height: 32 })
    }
    /** One automatic basic attack, up to its release. */
    const strike = () => {
        u.attacking = false
        attack.mockClear()
        tick(0, 0, undefined, 0)
        expect(u.target).toBe(enemy)
        expect(attack).toHaveBeenCalledOnce()
        hit()
    }
    /** One automatic arrow, from the release to the damage on the selected enemy. */
    const shoot = () => {
        const fired = arrows()
        strike()
        expect(arrows()).toBe(fired + 1)
        const taken = vi.fn()
        enemy.on("damage-taken", taken)
        const before = enemy.health
        landArrow(shots()[fired], enemy, scene, overlap)
        enemy.off("damage-taken", taken)
        expect(enemy.health).toBeLessThan(before)
        expect(taken).toHaveBeenCalledOnce()
        expect(taken).toHaveBeenCalledWith(expect.closeTo(before - enemy.health), u)
    }
    const human = u.calculateAttackRange()

    // The chosen stance alone changes nothing: she is human, and shoots, until she casts.
    place(human)
    u.mana = 0
    shoot()
    expect(u.druidForm).toBe("human")
    expect(arrows()).toBe(1)

    // The cast comes from her own full mana bar, allowed by the controller.
    u.attacking = false
    u.health = u.maxHealth / 2
    const wounded = u.health
    const cast = vi.fn()
    u.on("cast", cast)
    u.gainMana(u.maxMana)
    expect(cast).toHaveBeenCalledOnce()
    expect(u.druidForm).toBe(form)

    if (form === "human") {
        expect(u.health).toBeGreaterThan(wounded)
        expect(u.calculateAttackRange()).toBe(human)
        shoot()
        expect(arrows()).toBe(2)
        return
    }
    if (form === "cat") {
        // Her pounce is the controller's own displacement and ends beside the enemy.
        expect(u.control?.motion?.step?.target).toBe(enemy)
        const from = u.x
        tick(0, 0, undefined, 0)
        expect(u.control?.motion?.step).toBeUndefined()
        expect(u.x).toBeGreaterThan(from)
    }
    const reach = u.calculateAttackRange()
    expect(reach).toBeLessThan(human)
    u.attacking = false
    attack.mockClear()
    place(reach + 1)
    tick(0, 0, undefined, 0)
    expect(u.target).toBeUndefined()
    expect(attack).not.toHaveBeenCalled()

    place(reach)
    const taken = vi.fn()
    enemy.on("damage-taken", taken)
    const before = enemy.health
    counters.length = 0
    strike()
    if (form === "bear") {
        expect(counters).toHaveLength(1)
        const [sweep] = counters
        const impact = Math.acos(1 - 2 * FANDRAL_FLAME_SLASH_IMPACT_PROGRESS) / Math.PI
        sweep.onUpdate({ getValue: () => impact - 0.01 })
        expect(enemy.health).toBe(before)
        sweep.onUpdate({ getValue: () => impact + 0.01 })
        expect(enemy.health).toBeLessThan(before)
        sweep.onComplete()
    }
    expect(taken).toHaveBeenCalledOnce()
    expect(taken).toHaveBeenCalledWith(expect.closeTo(before - enemy.health), u)
    expect(enemy.health).toBeLessThan(before)
    expect(arrows()).toBe(1)

    timers.find(({ ms }) => ms === HELYNA_TRANSFORMATION_DURATION_MS)!.done()
    expect(u.druidForm).toBe("human")
    expect(u.calculateAttackRange()).toBe(human)
    place(human)
    shoot()
    expect(arrows()).toBe(2)
})
it("o anfitrião aplica o automático ao convidado à distância pelos comandos recebidos", () => {
    const { hero, enemy, scene, hit, attack, effects } = setup("laherce")
    const overlap = vi.fn((..._: unknown[]) => ({ destroy: vi.fn() }))
    Object.assign(scene, { events: new runtime.Events.EventEmitter(), physics: permissive({ add: permissive({ overlap }) }), children: { list: [] } })
    const map = new DungeonLayout(24, 12, 1)
    map.carve(1, 1, 22, 10)
    const sight = { geo: new DungeonGeometry(map), changes: [] } as unknown as DungeonVisibility
    const host = CharacterRegistry.create("maximus", scene, "host-unit")
    const party = [
        new Participant(host, "maximus", new AdventureEncounter("run", "host"), sight, "maximus"),
        new Participant(hero, "laherce", new AdventureEncounter("run", "guest"), sight, "laherce"),
    ]
    const send = vi.fn()
    const session = { id: "host", host: true, suspended: false, send, lobby: { attempt: "run", find: () => ({ slot: 2, online: true }) } }
    const replication = new AdventureReplication(
        session as unknown as AdventureSession, scene, party, sight, vi.fn(), vi.fn(), vi.fn(), vi.fn(), vi.fn(),
        { sync: vi.fn() } as unknown as AdventureEconomyReplication,
    )
    const receive = (session as unknown as AdventureSession).onPacket!
    Object.assign(replication, { ready: true })
    let sequence = 0
    const step = (aimX: number, aimY: number, aimSource: AimSource, moveX = 0) => {
        const command = { encounterId: "run", playerId: "guest", sequence: ++sequence, aimX, aimY, aimSource, moveX, moveY: 0 }
        receive("guest", { kind: "input", data: [command, 960, 540, party[1].epoch] } as never, true)
        replication.before(16)
        hero.update(sequence, 16)
    }
    hero.setPosition(200, 200)
    enemy.setPosition(200 + hero.calculateAttackRange() + 1, 200)
    step(0, 0, "touch")
    expect(hero.target).toBeUndefined()
    hero.x += 10
    step(0, 0, "touch", 1)
    expect(hero.target).toBe(enemy)
    expect(hero.facing).toBe("right")
    const before = enemy.health
    const taken = vi.fn()
    enemy.on("damage-taken", taken)
    hit()
    const arrow = effects.find((x): x is Arrow => x instanceof Arrow)!
    landArrow(arrow, enemy, scene, overlap)
    expect(enemy.health).toBeLessThan(before)
    expect(taken.mock.calls.every(([amount, from]) => amount > 0 && from === hero)).toBe(true)
    const other = addFoe(scene, 210, 300)
    Object.assign(scene.enemyTeam, { getChildren: () => [enemy, other] })
    step(0, 1, "mouse")
    expect(hero.target).toBe(other)
    hero.attacking = false
    attack.mockClear()
    step(-1, 0, "touch")
    expect(hero.target).toBeUndefined()
    expect(attack).not.toHaveBeenCalled()
    step(0, 0, "touch")
    expect(attack).toHaveBeenCalledOnce()
    party[1].last = -Infinity
    replication.before(16)
    hero.update(++sequence, 16)
    expect(hero.target).toBeUndefined()
})

function approachRoom(name: string) {
    const { scene, hero, e } = setup("laherce")
    const clock = { nowMs: 0 }
    Object.assign(scene, { combatClock: clock, combatProximity: { invalidate: vi.fn(), queryAvoidanceNeighbors: () => [] } })
    const map = new DungeonLayout(13, 9, 1)
    map.carve(1, 1, 11, 7)
    const nav = new DungeonNavigation(new DungeonGeometry(map)), group = new AdventureEnemySimulation()
    const unit = MonsterRegistry.create(name, scene)
    unit.refreshStats()
    Object.assign(unit, { visible: true, active: true, team: scene.enemyTeam })
    const origin = { x: 200, y: 96 }
    unit.setPosition(origin.x, origin.y)
    const ctrl = new AdventureEnemy(unit, e, hero, nav, { id: name, name, origin, patrol: [origin], seed: 1 }, group)
    unit.control = ctrl
    Object.assign(hero, { visible: true, active: true })
    const swing = vi.spyOn(unit, "onAnimationFrame").mockImplementation(() => {})
    const walk = vi.spyOn(unit.animator, "walk")
    const step = () => {
        clock.nowMs += 1000 / 60
        group.update(hero)
        ctrl.decide()
        const { x, y } = unit.moving ? unit.body!.velocity : { x: 0, y: 0 }
        unit.setPosition(unit.x + x / 60, unit.y + y / 60)
    }
    const range = unit.calculateAttackRange()
    const stop = approachDistance(range, range <= tile, training.approach)
    const gap = () => Math.hypot(hero.x - unit.x, hero.y - unit.y)
    return { hero, unit, ctrl, step, swing, walk, range, stop, gap, clock }
}

it("o monstro corpo a corpo golpeia ao entrar no alcance, fecha até a parada e não para ao herói recuar dentro do alcance", () => {
    const { hero, unit, ctrl, step, swing, walk, range, stop, gap } = approachRoom("skeleton")
    expect(range).toBeLessThanOrEqual(tile)
    hero.setPosition(unit.x + (stop + range) / 2, unit.y)
    step()
    expect(ctrl.behavior.state).toBe("combat")
    expect(unit.attacking).toBe(true)
    expect(swing).toHaveBeenCalledOnce()
    expect(unit.moving).toBe(true)
    expect(unit.body!.velocity.x).toBeGreaterThan(0)
    walk.mockClear()
    for (let i = 0; unit.moving && i < 120; i++) step()
    expect(unit.moving).toBe(false)
    expect(walk).not.toHaveBeenCalled()
    expect(gap()).toBeLessThanOrEqual(stop)
    hero.setPosition(unit.x + (stop + range) / 2, unit.y)
    const taken = vi.fn()
    hero.on("damage-taken", taken)
    const before = hero.health
    step()
    expect(ctrl.behavior.state).toBe("combat")
    expect(unit.moving).toBe(false)
    swing.mock.calls[0][2]()
    expect(hero.health).toBeLessThan(before)
    expect(taken.mock.calls.some(([amount, from]) => amount > 0 && from === unit)).toBe(true)
    hero.setPosition(unit.x + range + 8, unit.y)
    step()
    expect(ctrl.behavior.state).toBe("pursuit")
})

it("o monstro à distância fecha até a parada sem recuar e só recua abaixo da distância de recuo", () => {
    const { hero, unit, ctrl, step, range, stop, gap, clock } = approachRoom("skeleton_archer")
    expect(range).toBeGreaterThan(tile)
    hero.setPosition(unit.x + (stop + range) / 2, unit.y)
    step()
    expect(ctrl.behavior.state).toBe("combat")
    expect(unit.body!.velocity.x).toBeGreaterThan(0)
    for (let i = 0; unit.moving && i < 120; i++) step()
    expect(gap()).toBeLessThanOrEqual(stop)
    expect(gap()).toBeGreaterThan(range * training.kite)
    unit.attacking = false
    hero.setPosition(unit.x + (range * training.kite) / 2, unit.y)
    // The approach route is still due later: the first frame of the retreat must not reuse it.
    Object.assign(ctrl, { next: clock.nowMs + 10_000 })
    step()
    expect(ctrl.behavior.state).toBe("combat")
    expect(unit.body!.velocity.x).toBeLessThan(0)
})

function companionRoom(name: Pilot) {
    const ctx = setup(name)
    const { hero, enemy, scene, e } = ctx
    const map = new DungeonLayout(12, 12, 1)
    map.carve(1, 1, 10, 10)
    const ai = new AdventureCompanion(hero, e, new DungeonNavigation(new DungeonGeometry(map)), 0)
    Object.assign(scene, { combatProximity: { invalidate: vi.fn(), queryCircle: () => [hero, enemy], queryAvoidanceNeighbors: () => [] } })
    hero.control = ai
    ai.leader = hero
    const range = hero.calculateAttackRange()
    const stop = approachDistance(range, meleeOf(name), training.approach)
    const place = (gap: number, angle: number) => enemy.setPosition(hero.x + Math.cos(angle) * gap, hero.y + Math.sin(angle) * gap)
    return { ...ctx, ai, range, stop, place }
}

it.each(["reno", "laherce"] as const)("%s fecha a distância sem virar o golpe em curso ao cruzar a fronteira de direção", (name) => {
    const { hero, ai, range, stop, place } = companionRoom(name)
    const velocity = vi.spyOn(hero, "setVelocity")
    const edge = Math.PI / 4
    hero.setPosition(384, 384)
    place((stop + range) / 2, -edge + 0.1)
    ai.decide()
    expect(hero.attacking).toBe(true)
    const facing = hero.facing
    expect(facing).toBe("right")
    place((stop + range) / 2, -edge - 0.1)
    ai.decide()
    expect(hero.attacking).toBe(true)
    expect(hero.facing).toBe(facing)
    const [vx, vy] = velocity.mock.calls.at(-1)!
    expect(Math.hypot(vx, vy)).toBeGreaterThan(0)
})

it("o aliado assentado segue parado e tira vida do próprio alvo quando ele recua dentro do alcance", () => {
    const { hero, enemy, ai, range, stop, place, hit } = companionRoom("maximus")
    const velocity = vi.spyOn(hero, "setVelocity")
    place(stop - 2, 0)
    ai.decide()
    expect(hero.attacking).toBe(true)
    place((stop + range) / 2, 0)
    ai.decide()
    expect(ai.state).toBe("Combatendo")
    const [vx, vy] = velocity.mock.calls.at(-1)!
    expect(Math.hypot(vx, vy)).toBe(0)
    expect(hero.moving).toBeFalsy()
    const taken = vi.fn()
    enemy.on("damage-taken", taken)
    const before = enemy.health
    hit()
    expect(enemy.health).toBeLessThan(before)
    expect(taken.mock.calls.some(([amount, from]) => amount > 0 && from === hero)).toBe(true)
})

it("Reno para no meio do disparo sem virar o golpe e a flecha sai do encaixe da pose em curso", () => {
    const { hero, enemy, scene, ai, range, stop, place, hit, effects } = companionRoom("reno")
    const overlap = vi.fn((..._: unknown[]) => ({ destroy: vi.fn() }))
    Object.assign(scene, { physics: permissive({ add: permissive({ overlap }) }) })
    hero.setPosition(384, 384)
    const edge = Math.PI / 4
    place((stop + range) / 2, -edge + 0.1)
    ai.decide()
    expect(hero.attacking).toBe(true)
    expect(hero.facing).toBe("right")
    const right = hero.shotOrigin()
    place(stop / 2, -edge - 0.3)
    ai.decide()
    expect(ai.state).toBe("Combatendo")
    expect(hero.moving).toBeFalsy()
    expect(hero.attacking).toBe(true)
    expect(hero.facing).toBe("right")
    const taken = vi.fn()
    enemy.on("damage-taken", taken)
    const before = enemy.health
    hit()
    const shards = effects.filter((f): f is IceShard => f instanceof IceShard)
    expect(shards).toHaveLength(1)
    const [shard] = shards
    expect([shard.startX, shard.startY]).toEqual([right.x, right.y])
    expect([shard.startX, shard.startY]).not.toEqual([hero.x, hero.y])
    hero.facing = "up"
    const up = hero.shotOrigin()
    hero.facing = "right"
    expect([shard.startX, shard.startY]).not.toEqual([up.x, up.y])
    const contact = overlap.mock.calls.find(([a, b]) => a === shard && b === hero.getEnemyTeam())
    expect(contact).toBeDefined()
    Object.assign(shard.body, { prevFrame: { x: shard.x, y: shard.y }, prev: { x: shard.x, y: shard.y }, position: { x: enemy.x, y: enemy.y } })
    ;(contact![2] as (a: unknown, b: unknown) => void)(shard, enemy)
    expect(enemy.health).toBeLessThan(before)
    expect(taken.mock.calls.some(([amount, from]) => amount > 0 && from === hero)).toBe(true)
})

it("o monstro que para no meio do golpe iniciado na aproximação mantém a direção até o golpe acabar", () => {
    const { hero, unit, step, range, stop } = approachRoom("skeleton_archer")
    hero.setPosition(unit.x + (stop + range) / 2, unit.y)
    step()
    expect(unit.attacking).toBe(true)
    expect(unit.facing).toBe("right")
    hero.setPosition(unit.x + stop * 0.25, unit.y + stop * 0.75)
    step()
    expect(unit.moving).toBe(false)
    expect(unit.facing).toBe("right")
    unit.attacking = false
    step()
    expect(unit.facing).toBe("down")
})
