import { expect, it, vi } from 'vitest'
import { Game } from '../../src/game/scenes/Game'
import { CharacterRegistry } from '../../src/game/creature/CharacterRegistry'
import { MonsterRegistry } from '../../src/game/creature/monsters/MonsterRegistry'
import { DivineFervor } from '../../src/game/objects/StatusEffect/DivineFervor'
import { fervor } from '../../src/game/objects/StatusEffect/FervorState'
import { PlayerTeam } from '../../src/game/creature/character/PlayerTeam'
import { Knight as Maximus } from '../../src/game/creature/classes/Maximus'
import { Freud } from '../../src/game/creature/classes/Freud'
import { Barbarian } from '../../src/game/creature/classes/Barbarian'
import { ItemRegistry } from '../../src/game/systems/Items/ItemRegistry'
import { TraitsRegistry } from '../../src/game/systems/Traits/TraitsRegistry'
import { createCombatArena } from '../support/combatArena'
import { GameRecordTraits } from '../../src/game/systems/GameRecordTraits'
import { GameRecordStatistics, normalizeGameRecords } from '../../src/game/systems/GameRecordStatistics'
import { RunPersistence } from '../../src/game/systems/Run/RunPersistence'
import { sanitizeProgress } from '../../src/game/systems/Run/RunSaveSchema'

const runtime = await vi.hoisted(async () => {
    const { createPhaserRuntimeStub } = await import('../support/phaserRuntimeStub')
    return Object.assign(globalThis, { Phaser: createPhaserRuntimeStub() }).Phaser
})
vi.mock('phaser', () => new Proxy({ default: runtime }, {
    get: (target, key) => key in target ? Reflect.get(target, key) : Reflect.get(runtime, key), has: () => true,
}))

function setup() {
    const { scene, playerTeam, addPlayer, addEnemy } = createCombatArena({ state: 'idle' })
    const ticks = new Set<() => void>()
    Object.assign(scene.time, { addEvent({ callback }: { callback: () => void }) {
        ticks.add(callback)
        return { remove: () => ticks.delete(callback) }
    } })
    Object.assign(scene, { saveProgress: vi.fn() })
    Object.assign(playerTeam, { resetTraits: PlayerTeam.prototype.resetTraits, saveCurrentCharacters: vi.fn() })
    const mage = addPlayer(new Freud(scene, 'mage'))
    const a = addPlayer(new Maximus(scene, 'a'))
    const b = addPlayer(new Maximus(scene, 'b'))
    for (const unit of [mage,a,b]) Object.assign(unit, { baseAbilityPower: 100 })
    scene.playerTeam.resetTraits()
    const item = (trait = 'Arcanist') => ItemRegistry.create({ key: 'sinergizer', trait }, scene)
    const active = (name = 'Arcanist') => scene.playerTeam.activeTraits.find(t => t.name === name)
    return { scene, mage, a, b, item, active, ticks, addPlayer, addEnemy }
}

it("Holy 6 replaces the earlier stages and heals once after repeated recompositions",()=>{
    const {scene,addPlayer,addEnemy,item,active}=setup()
    const [godric,melo,lala,grok,iago,chichi,copy]=["godric","melo","lalatina","grok","iago","chichi","godric"]
        .map((name,i)=>addPlayer(CharacterRegistry.create(name,scene,String(i))))
    copy.equipItem(item("Holy"))
    expect(active("Holy")!.activeComp.size).toBe(3)
    const last=item("Holy")
    grok.equipItem(item("Holy"))
    iago.equipItem(item("Holy"))
    chichi.equipItem(last)
    expect(active("Holy")!.activeStage).toBe(6)
    chichi.unequipItem(last)
    expect(active("Holy")!.activeStage).toBe(4)
    chichi.equipItem(last)
    for(let i=0;i<3;i++)scene.playerTeam.resetTraits()
    expect(active("Holy")!.activeStage).toBe(6)
    melo.maxHealth=625
    melo.health=125
    lala.health=120
    const heal=vi.spyOn(melo,"heal")
    scene.state="fighting"
    const enemy=addEnemy(MonsterRegistry.create("skeleton",scene),32,0)
    enemy.health=enemy.maxHealth=10000
    godric.target=enemy
    for(let i=0;i<200&&!godric.casting;i++)godric.regenMana(100)
    expect(heal).toHaveBeenCalledOnce()
    expect(heal.mock.calls[0][0]).toBeCloseTo(100)
    DivineFervor.current(godric)!.update(fervor.prayer)
    godric.landAttack()
    expect(heal).toHaveBeenCalledOnce()
})

it.each(TraitsRegistry.names())('grants %s once and preserves natural membership', name => {
    const { a, item, active } = setup()
    const natural = active(name)?.activeComp.has(a.name) ?? false
    const first = item(name), second = item(name)
    a.equipItem(first)
    const size = active(name)!.activeComp.size
    a.equipItem(second)
    expect(active(name)!.activeComp.size).toBe(size)
    a.unequipItem(first)
    expect(active(name)!.activeComp.has(a.name)).toBe(true)
    a.unequipItem(second)
    expect(active(name)?.activeComp.has(a.name) ?? false).toBe(natural)
})

it('moves AP ticks between twins and clears the previous holders on loss of stage', () => {
    const { scene, mage, a, b, item, active, ticks } = setup()
    const copy = item()
    const stage = Math.min(...active()!.stages.keys())
    expect(active()!.activeComp.size).toBe(stage - 1)
    a.equipItem(copy)
    expect(active()!.activeStage).toBe(stage)
    const fight = (targets: { id: string }[]) => {
        const units = [mage,a,b]
        const before = units.map(u => u.abilityPower)
        scene.state = 'fighting'
        ticks.forEach(fn => fn())
        expect(units.filter((u,i) => u.abilityPower > before[i]).map(u => u.id)).toEqual(targets.map(u => u.id))
        scene.state = 'idle'
    }
    fight([mage,a])
    b.equipItem(copy)
    fight([mage,b])
    const extra = item()
    a.equipItem(extra)
    expect(active()!.activeComp.size).toBe(stage)
    fight([mage,a,b])
    a.unequipItem(extra)
    b.unequipItem(copy)
    fight([])
    expect(ticks.size).toBe(0)
})

it('keeps distinct sources and preserves the holder on a refused transfer', () => {
    const { a, b, mage, active, item, scene } = setup()
    const copy = item()
    const druid = item('Druid')
    const hp = a.maxHealth
    a.equipItem(copy)
    a.equipItem(druid)
    expect(a.maxHealth).toBeGreaterThan(hp)
    b.equipItem(ItemRegistry.create('thiefsgloves', scene))
    expect(b.equipItem(copy)).toBeUndefined()
    expect(copy.user).toBe(a)
    expect(active('Druid')!.activeComp.has(a.name)).toBe(true)
    const [record] = normalizeGameRecords([{ floor: 1, finishedAt: 1, comp: [a.getDto(), b.getDto(), mage.getDto()] }])
    expect(record.comp[0].items).toEqual([copy,druid].map(i => ({ key: i.key, trait: i.grantedTrait })))
    expect(GameRecordTraits.resolve(record)).toContainEqual({ name: 'Arcanist', stage: active()!.activeStage })
    const stats = new GameRecordStatistics([record], GameRecordTraits.fromComposition)
    expect(stats.traits.find(t => t.name === 'Arcanist')?.count).toBe(1)
    a.unequipItem(druid)
    expect(a.maxHealth).toBe(hp)
    expect(active()!.activeComp.has(a.name)).toBe(true)
})

it("Holy 6 and Spirit Spear renew Fervor through real mana gain without stacking",()=>{
    const {scene,addPlayer,addEnemy,item}=setup()
    const [godric,,, ...extras]=["godric","melo","lalatina","grok","iago","chichi"]
        .map(name=>addPlayer(CharacterRegistry.create(name,scene,name)))
    for(const unit of extras)unit.equipItem(item("Holy"))
    godric.equipItem(ItemRegistry.create("shojin",scene))
    const base=godric.attackSpeed
    scene.state="fighting"
    const enemy=addEnemy(MonsterRegistry.create("skeleton",scene),32,0)
    enemy.health=enemy.maxHealth=100000
    godric.target=enemy
    const casts:number[]=[]
    let t=0,progress=0,lit=0
    godric.on("cast",()=>casts.push(t))
    // Nominal uninterrupted contact; no animation rounding or incoming attacks.
    for(;t<30000;t+=10){
        DivineFervor.current(godric)?.update(10)
        godric.regenMana(10)
        if(godric.casting)continue
        if(DivineFervor.current(godric))lit+=10
        expect(godric.attackSpeed).toBeLessThanOrEqual(base*(1+fervor.speed)+1e-9)
        progress+=godric.attackSpeed/100
        if(progress>=1){progress--;godric.landAttack()}
    }
    expect(casts.length).toBeGreaterThan(2)
    expect(casts.some((ms,i)=>i>0&&ms-casts[i-1]<fervor.duration+fervor.prayer)).toBe(true)
    expect(lit).toBeGreaterThan(0)
    if(process.env.GODRIC_METRICS)process.stdout.write(JSON.stringify({casts,lit})+"\n")
})

it.each(['Winter','Destiny','Attacker','Feral','Sorcerer','Deatheater','Holy'])('cleans %s when the granted stage ends', name => {
    const { mage, a, b, item, active } = setup()
    const copy = item(name)
    const snapshot = () => [a.attackDamage, a.maxHealth, a.tryCrit, a.destinyRolls, a.manaPerSecond,
        ...['cast','died','damage-taken','dealt-damage'].map(event => a.listenerCount(event))]
    const before = snapshot()
    mage.equipItem(item(name))
    a.equipItem(copy)
    expect(active(name)!.activeStage).toBeGreaterThan(0)
    expect(snapshot()).not.toEqual(before)
    if (name === 'Holy') {
        b.health = 1
        a.health /= 2
        const heal = vi.spyOn(a, 'heal').mockImplementation(() => undefined)
        mage.emit('cast')
        expect(heal).toHaveBeenCalledOnce()
    }
    a.unequipItem(copy)
    expect(snapshot()).toEqual(before)
})

it('keeps natural Colossi out of Quicksilver and Striker’s Flail conversions in the Tower', () => {
    const { a, addPlayer, scene, active } = setup()
    a.equipItem(ItemRegistry.create('quicksilver', scene))
    a.equipItem(ItemRegistry.create('strikersflail', scene))
    const { critChance, maxHealth, armor } = a
    addPlayer(new Barbarian(scene, 'grok'))
    scene.playerTeam.resetTraits()
    const trait = active('Colossi')!
    const boost = trait.stages.get(trait.activeStage)!
    expect(a.armor).toBeCloseTo(armor + boost.armor)
    expect(a.critChance).toBeCloseTo(critChance)
    expect(a.maxHealth).toBeCloseTo(maxHealth + a.baseMaxHealth * boost.healthMultiplier)
})

it('applies granted Colossi after Quicksilver in either order', () => {
    function measure(first: boolean) {
        const { mage, scene, item, active } = setup()
        const band = ItemRegistry.create('quicksilver', scene)
        const grant = item('Colossi')
        mage.equipItem(band)
        const initial = mage.critChance
        const armor = mage.armor
        if (first) mage.unequipItem(band)
        mage.equipItem(grant)
        if (first) mage.equipItem(band)
        const trait = active('Colossi')!
        expect(mage.armor).toBeCloseTo(armor + trait.stages.get(trait.activeStage)!.armor)
        expect(mage.critChance).toBeCloseTo(initial)
        return mage.critChance
    }
    expect(measure(true)).toBe(measure(false))
})

it('saves the final transfer and reordered backpack in one batch and restores live copies', () => {
    const { a, b, scene, item } = setup()
    const data = new Map<string, string>()
    const storage = {
        getItem: (key: string) => data.get(key) ?? null,
        setItem: (key: string, value: string) => { data.set(key, value) },
        removeItem: (key: string) => { data.delete(key) },
    }
    const writer = new RunPersistence(() => storage)
    Object.assign(scene, { runPersistenceInstance: writer, saveProgress: Game.prototype.saveProgress })
    scene.playerTeam.saveCurrentCharacters = PlayerTeam.prototype.saveCurrentCharacters
    const copy = item(), first = item('Holy'), last = item('Druid')
    scene.inventory.add(first).add(last)
    a.equipItem(copy)
    const equipped = () => scene.getSavedCharacters().filter(unit => unit.items.length)
    expect(equipped()[0].id).toBe(a.id)
    writer.batch(() => {
        b.equipItem(copy)
        expect(scene.inventory.reorder(last.id, 0)).toBe(true)
        expect(equipped()[0].id).toBe(a.id)
    })
    const reader = new RunPersistence(() => storage)
    Object.assign(scene, { runPersistenceInstance: reader })
    const saved = equipped()
    expect(saved.map(unit => unit.id)).toEqual([b.id])
    const restored = new Maximus(scene, 'loaded')
    restored.loadFromDto(saved[0])
    expect([...restored.items].map(i => i.grantedTrait)).toEqual(['Arcanist'])
    const progress = sanitizeProgress(reader.read('progress').value, {
        hasItem: key => ItemRegistry.has(key), hasTrait: name => TraitsRegistry.names().includes(name),
        hasCharacter: () => true, hasAugment: () => false,
    }).value
    expect(progress.availableItems.map(entry => ItemRegistry.create(entry, scene, true).grantedTrait)).toEqual(['Druid', 'Holy'])
})
