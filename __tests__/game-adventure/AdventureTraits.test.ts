import { it, expect, vi } from "vitest"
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
import { createCreatureScene } from "../support/creatureWorld"
import { CharacterRegistry } from "../../src/game/creature/CharacterRegistry"
import { ItemRegistry } from "../../src/game/systems/Items/ItemRegistry"
import { AdventureLoot } from "../../src/game/systems/Adventure/Economy/AdventureLoot"
import { AdventureHealthPotion } from "../../src/game/systems/Adventure/Economy/AdventureHealthPotion"
import { divineProtection } from "../../src/game/creature/classes/AbelFormulas"
import { AdventureEquipment, heroProgress, projectStats, stats } from "../../src/game/systems/Adventure/Economy/AdventureEquipment"
import { composition, synergies, rebuild } from "../../src/game/systems/Adventure/Party/AdventureTraits"
import type { PlayerTeam } from "../../src/game/creature/character/PlayerTeam"
import { RNG } from "../../src/game/tools/RNG"
import { AdventureParty } from "../../src/game/systems/Adventure/Party/AdventureParty"
import { Dot } from "../../src/game/objects/StatusEffect/Dot"
import { EventBus } from "../../src/game/tools/EventBus"

vi.mock("../../src/game/systems/Adventure/Dungeon/DungeonRecruit", () => ({
    DungeonRecruit: class { x = 100; y = 100; set() {}; dispose() {} },
}))

function group(...names: string[]) {
    const { scene } = createCreatureScene({ state: "fighting", events: new Phaser.Events.EventEmitter(), combatClock: { nowMs: 0 } })
    const units = names.map((name, i) => CharacterRegistry.create(name, scene, `member:${i}`))
    const team = { activeTraits: [], getChildren: () => units, contains: () => true } as unknown as PlayerTeam
    Object.assign(scene, { playerTeam: team, enemyTeam: { getChildren: () => [] }, addPlayerGold: vi.fn() })
    for (const u of units) {
        u.team = team
        u.refreshStats()
    }
    const gear = new AdventureEquipment(new AdventureLoot({ size: "medium", theme: "dark-dungeon", seed: 42, floor: 1 }, ItemRegistry))
    return { scene, units, gear, apply: (members = units) => rebuild(team, members, gear) }
}

it("converte a armadura de Colossi em crítico e depois em vida na ficha e no combate", () => {
    const { units, gear, apply } = group("maximus", "grok")
    const [u] = units
    const items = ["strikersflail", "quicksilver"].map(key => ({ key, id: key }))
    gear.sync(u, items)
    const before = stats(u), bare = projectStats(u, [], {})
    apply()
    const active = projectStats(u, [], {})
    expect(active.armor).toBeGreaterThan(bare.armor)
    expect(u.critChance - before.critChance).toBeCloseTo(active.armor - bare.armor)
    expect(u.maxHealth - before.maxHealth).toBeGreaterThan(active.maxHealth - bare.maxHealth)
    expect(stats(u)).toEqual(projectStats(u, items, {}))
    apply([u])
    expect(stats(u)).toEqual(before)
    expect(projectStats(u, items, {})).toEqual(before)
})

function previewParty() {
    const { scene, units, gear } = group("maximus", "megumin")
    const people = units.map(unit => ({ unit, encounter: { playerId: unit.name, phase: "playing" } }))
    Object.assign(scene.playerTeam, { on: vi.fn(), off: vi.fn(), addCombatant: vi.fn() })
    vi.stubGlobal("location", { search: "?preview=party" })
    try {
        return new AdventureParty(scene, people as never, { clear: () => true } as never,
            { sees: () => true, geo: { interaction: { eligible: () => true } } } as never,
            { size: "medium", theme: "dark-dungeon", seed: 42, floor: 1 },
            { authority: {}, gear, changed: vi.fn() } as never,
            { id: "maximus", lobby: { find: () => ({ online: true }) } } as never)
    } finally { vi.unstubAllGlobals() }
}
it('reaplica Druid, Swift e Assassin sem duplicar efeitos e compara a ficha',()=>{
    const {units,apply}=group('fandral','mordred','lizwan','frank')
    const base=units[0].maxHealth
    apply()
    expect(units[0].maxHealth).toBeGreaterThan(base)
    const first=units.map(stats)
    apply()
    expect(units.map(stats)).toEqual(first)
    for(const u of units)expect(projectStats(u,[],{})).toEqual(stats(u))
})
it('Clover conserva uma única repetição de Sorcerer ao reequipar e retomar, e a perde ao desfazer a composição', () => {
    const { units, apply, gear, scene } = group('clover', 'megumin')
    apply()
    const [u] = units, state = u.adventureCombat!
    const repeat = vi.spyOn(u, 'castAbility').mockImplementation(() => {})
    u.emit('cast')
    const [{ due, multiplier }] = state.recasts
    gear.rebuild(u)
    const saved = structuredClone(state.snapshot(due / 2))
    state.resume(saved, scene.combatClock.nowMs)
    state.resolveRecasts(due / 2 - 1)
    expect(repeat).not.toHaveBeenCalled()
    state.resolveRecasts(due / 2)
    state.resolveRecasts(due)
    expect(repeat).toHaveBeenCalledExactlyOnceWith(multiplier)
    u.emit('cast')
    expect(state.recasts).toHaveLength(1)
    apply([u])
    state.resolveRecasts(due * 2)
    expect(repeat).toHaveBeenCalledOnce()
})

it.each([[0,false],[2,false],[0,true],[2,true]] as const)("Flicker Blade mantém atributos e previsão da poção com %i acúmulos prévios e Gunblade=%s", (prior, gunblade) => {
    const equipped = [{key:"flickerblade", id:"blade"}]
    if (gunblade) equipped.unshift({key:"hextechgunblade", id:"gun"})
    function setup() {
        const {units, gear, apply} = group("abel", "arthas")
        const [u] = units
        Object.assign(u.team, { damageChart: { plotHealing: vi.fn() } })
        apply()
        gear.sync(u, equipped)
        const blade = [...u.items].find(item => item.id === "blade")!.expedition!
        const values = () => [u.attackDamage, u.abilityPower, u.shieldGrant(AdventureHealthPotion.dose(u))]
        return { u, gear, blade, values }
    }
    const live = setup(), { u, gear, blade } = live
    for (let i = 0; i < prior; i++) u.emit("afterAttack")
    u.active = false
    u.health = 0
    u.emit("died")
    gear.rebuild(u)
    u.emit("adventure-revive")
    const before = live.values()
    u.emit("afterAttack")
    expect(blade.hits).toBe(prior + 1)
    const expected = live.values()
    expected.forEach((v,i) => expect(v).toBeGreaterThan(before[i]))
    function checkProjection(run: ReturnType<typeof setup>) {
        const projected = projectStats(run.u,equipped,{...heroProgress(run.u), blade:run.blade.hits})
        expect(projected.attackDamage).toBeCloseTo(expected[0])
        expect(projected.abilityPower).toBeCloseTo(expected[1])
        expect(divineProtection(AdventureHealthPotion.dose(run.u), projected.abilityPower, run.u.baseAbilityPower)).toBeCloseTo(expected[2])
    }
    checkProjection(live)
    const saved = JSON.parse(JSON.stringify({combat:u.adventureCombat!.snapshot(0), hits:blade.hits, hp:u.health}))
    gear.rebuild(u)
    const restored = setup()
    restored.u.adventureCombat!.resume(saved.combat,0)
    restored.u.health = saved.hp
    restored.blade.hits = saved.hits
    restored.gear.rebuild(restored.u)
    for (const run of [live,restored]) {
        expect(run.blade.hits).toBe(prior + 1)
        run.values().forEach((v,i) => expect(v).toBeCloseTo(expected[i]))
        checkProjection(run)
    }
})

it.each([false, true])("Flicker Blade e Titan's Resolve preservam AD, AP e poção nas duas ordens, Gunblade=%s", gunblade => {
    const equipped = [{key:"flickerblade", id:"blade"}, {key:"titanresolve", id:"titan"}]
    if (gunblade) equipped.push({key:"hextechgunblade", id:"gun"})
    function setup() {
        const { units:[u], gear } = group("abel")
        gear.sync(u, equipped)
        const progress = (id: string) => [...u.items].find(item => item.id === id)!.expedition!
        const values = () => [u.attackDamage, u.abilityPower, u.shieldGrant(AdventureHealthPotion.dose(u))]
        return {u, gear, progress, values}
    }
    function simulate(attackFirst: boolean) {
        const live = setup(), {u, gear, progress} = live
        const enemy = CharacterRegistry.create("laherce",u.scene,"enemy")
        Object.assign(enemy,{team:u.scene.enemyTeam})
        u.adventureCombat!.contact(enemy)
        u.health = u.maxHealth / 2
        if (attackFirst) u.emit("afterAttack", enemy)
        u.emit("damage-taken", 1, enemy)
        if (!attackFirst) u.emit("afterAttack", enemy)
        const expected = live.values()
        const hits = {blade:progress("blade").hits, titan:progress("titan").hits}
        expect(hits).toEqual({blade:1,titan:1})
        const saved = JSON.parse(JSON.stringify({hits, hp:u.health, combat:u.adventureCombat!.snapshot(0)}))
        const restored = setup()
        restored.u.adventureCombat!.resume(saved.combat,0)
        restored.u.health = saved.hp
        for (const id of Object.keys(hits)) restored.progress(id).hits = saved.hits[id]
        restored.gear.rebuild(restored.u)
        gear.rebuild(u)
        for (const run of [live, restored]) {
            run.values().forEach((value,i) => expect(value).toBeCloseTo(expected[i], 8))
            const sheet = projectStats(run.u,equipped,hits)
            expect(sheet.attackDamage).toBeCloseTo(expected[0], 8)
            expect(sheet.abilityPower).toBeCloseTo(expected[1], 8)
            expect(divineProtection(AdventureHealthPotion.dose(run.u),sheet.abilityPower,run.u.baseAbilityPower)).toBeCloseTo(expected[2], 8)
        }
        return expected
    }
    const first = simulate(true)
    simulate(false).forEach((value,i) => expect(value).toBeCloseTo(first[i], 8))
})

it("Abel mantém o bônus e o saldo ao reconstruir equipamento, até a segunda morte", () => {
    const { units, apply, gear } = group("abel", "arthas")
    const u = units[0]
    const plotHealing = vi.fn()
    Object.assign(u.team, { damageChart: { plotHealing } })
    apply()
    const equipped = [{key:"witsend", id:"wits"}]
    gear.sync(u, equipped)
    const original = () => [u.attributes.damage.subtotal, u.attributes.power.subtotal]
    const before = original()
    u.active = false
    u.health = 0
    u.emit("died")
    gear.rebuild(u)
    u.emit("adventure-revive")
    const shield = u.shield
    expect(plotHealing.mock.calls[0][1]).toBe(shield)
    expect(u.health).toBe(1)
    expect(shield).toBeGreaterThan(0)
    expect(u.adventureCombat?.reborn).toBe(true)
    const returned = stats(u)
    gear.rebuild(u)
    expect(stats(u)).toEqual(returned)
    expect(projectStats(u,equipped,heroProgress(u))).toEqual(returned)
    const restored = group("abel", "arthas")
    restored.apply()
    const copy = restored.units[0]
    restored.gear.sync(copy,equipped)
    copy.adventureCombat!.resume(JSON.parse(JSON.stringify(u.adventureCombat!.snapshot(0))),0)
    copy.health = u.health
    restored.gear.rebuild(copy)
    expect(stats(copy)).toEqual(returned)
    copy.emit("died")
    expect([copy.attributes.damage.subtotal, copy.attributes.power.subtotal]).toEqual(before)
    const items = [{key:"rabadon", id:"hat"}]
    gear.sync(u,items)
    const reborn = stats(u)
    apply()
    expect(u.shield).toBe(shield)
    expect(stats(u)).toEqual(reborn)
    expect(projectStats(u,items,heroProgress(u))).toEqual(reborn)
    u.active = false
    u.emit("died")
    expect(u.adventureCombat?.reborn).toBe(false)
    expect(u.adventureCombat?.revival).toBe(0)
    expect(u.abilityPower).toBeLessThan(reborn.abilityPower)
})

it('a disponibilidade de Deatheater pertence ao andar e a espera sobrevive à troca de equipamento',()=>{
    const {units,apply,gear}=group('frank','arthas')
    apply()
    const [u]=units,state=u.adventureCombat!
    u.active=false
    u.emit('died')
    expect(state.used).toBe(true)
    const until=state.revival
    expect(until).toBeGreaterThan(0)
    gear.rebuild(u)
    apply()
    expect(state.revival).toBe(until)
    const save=state.snapshot(until/2)
    state.resume(save,0)
    expect(state.revival).toBe(until/2)
    apply([u])
    expect(state.revival).toBe(0)
    apply()
    u.emit('died')
    expect(state.revival).toBe(0)
})

it("restaura uma oferta compatível após a saída de Megumin e recusa Yue obsoleta na autoridade", () => {
    const party = previewParty(), r = party.recruitment
    try {
        EventBus.emit("party-preview", "yue")
        expect(r.offer).toBe("yue")
        expect(party.decide(party.people[0], r.key, "decline")).toBe(true)
        party.people.pop()
        party.tick()
        EventBus.emit("party-preview", "restore")
        expect(composition(['maximus',r.offer!]).some(t=>t.activeComp.size===2)).toBe(true)
        r.set("yue")
        expect(party.decide(party.people[0], r.key, "accept")).toBe(false)
        expect(party.npc.size).toBe(0)
    } finally { party.dispose() }
})

it("a troca de Yue interrompe só seus pulsos de Incendiary na vítima", () => {
    const party = previewParty(), r = party.recruitment, human = party.people[0]
    try {
        EventBus.emit("party-preview", "yue")
        expect(party.decide(human, r.key, "accept")).toBe(true)
        const yue = [...party.npc.values()][0].unit
        const victim = CharacterRegistry.create("grok", yue.scene, "victim")
        Object.assign(yue.scene.enemyTeam, { getChildren: () => [victim] })
        const hit = vi.spyOn(victim, "takeDamage").mockReturnValue(1)
        const burns = [yue, party.people[1].unit].map(user => {
            const dot = new Dot({ target: victim, user, abilityName: "Incendiary", duration: 500, tickRate: 100, tickDamage: 1, damageType: "fire" })
            dot.start()
            dot.update(1)
            return dot
        })
        expect(hit).toHaveBeenCalledTimes(2)
        hit.mockClear()
        EventBus.emit("party-preview", "grok")
        expect(party.decide(human, r.key, yue.id)).toBe(true)
        for (const dot of burns) dot.update(dot.tickRate)
        expect(hit).toHaveBeenCalledTimes(1)
        expect(hit.mock.calls[0][1]).toBe(party.people[1].unit)
        expect([...victim.statusEffects]).toEqual([burns[1]])
    } finally { party.dispose() }
})

it("mantém vida proporcional, escudo, trava, carga de equipamento e projeção com Colossi", () => {
    const { units, gear, apply } = group("maximus", "grok")
    const [u] = units,
        titan = { key: "titanresolve", id: "titan" }
    gear.sync(u, [titan])
    const enemy = CharacterRegistry.create('laherce',u.scene,'enemy')
    Object.assign(enemy,{team:u.scene.enemyTeam})
    u.adventureCombat!.contact(enemy)
    u.emit("damage-taken", 1, enemy)
    u.health = u.maxHealth / 3
    u.shield = 23
    u.manaLocked = true
    const base = stats(u)
    apply()
    apply()
    expect(u.maxHealth).toBeGreaterThan(base.maxHealth)
    expect(stats(u)).toEqual(projectStats(u, [titan], { titan: 1 }))
    expect(u.health / u.maxHealth).toBeCloseTo(1 / 3)
    expect(u.shield).toBe(23)
    expect(u.manaLocked).toBe(true)
    apply([u])
    expect(stats(u)).toEqual(base)
    u.active = false
    u.health = 0
    apply()
    expect(u.active).toBe(false)
    expect(u.health).toBe(0)
})
it("libera apenas o gatilho de Noble ao sair Arthas e preserva o progresso", () => {
    const { units, apply, scene } = group("maximus", "arthas")
    const [u, arthas] = units,
        other = vi.fn()
    u.on("kill", other)
    Object.assign(arthas, { castsCount: 2 })
    const chance = vi.spyOn(RNG, "chance").mockReturnValue(1)
    try {
        apply()
        apply()
        u.emit("kill", arthas)
        expect(scene.addPlayerGold).toHaveBeenCalledTimes(1)
        expect(scene.addPlayerGold).toHaveBeenCalledWith(scene.floor + 1)
        expect(arthas).toHaveProperty("castsCount", 2)
        apply([u])
        u.emit("kill", arthas)
        expect(other).toHaveBeenCalledTimes(2)
        expect(scene.addPlayerGold).toHaveBeenCalledTimes(1)
        expect(u.listenerCount("kill")).toBe(1)
    } finally {
        chance.mockRestore()
    }
})
it("preserva canalização e contagem de ataques, sem repetir o gatilho de Incendiary", () => {
    const { units, apply } = group("megumin", "yue", "vania", "laherce")
    const [m, y, v, l] = units,
        prior = m.listenerCount("cast"),
        ad = l.attackDamage
    y.casting = true
    Object.assign(v, { attacksCount: 2 })
    apply()
    apply()
    expect(m.listenerCount("cast")).toBe(prior + 1)
    expect(y.casting).toBe(true)
    expect(v).toHaveProperty("attacksCount", 2)
    expect(l.attackDamage).toBeGreaterThan(ad)
    expect(stats(l)).toEqual(projectStats(l, [], {}))
    apply([m, l])
    expect(l.attackDamage).toBe(ad)
    expect(m.listenerCount("cast")).toBe(prior)
})
it("Grok ativa dois traits por nome distinto e concede os modificadores de cada estágio", () => {
    const names = ["maximus", "laherce", "grok", "grok"]
    const active = composition(names).filter((t) => t.activeStage)
    expect(active.map((t) => t.name).sort()).toEqual(["Attacker", "Colossi"])
    expect(synergies(names)).toEqual(synergies(names.slice(0, -1)))
    const unit = {
        baseAttackDamage: 20,
        baseMaxHealth: 100,
        health: 20,
        maxHealth: 100,
        armor: 0,
        lifesteal: 0,
        damage: 0,
        addStatValue(_: string, v: number) {
            this.damage += v
        },
    }
    for (const t of active) {
        expect(synergies(names).find((s) => s.name === t.name)?.stage).toBe(t.activeStage)
        t.applyModifier(unit as never)
    }
    expect(unit.armor).toBeGreaterThan(0)
    expect(unit.damage).toBeGreaterThan(0)
    expect(unit.lifesteal).toBeGreaterThan(0)
    expect(synergies(names.slice(0, 2)).some((s) => s.stage)).toBe(false)
})
