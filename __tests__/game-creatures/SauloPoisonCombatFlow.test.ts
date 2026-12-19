import { EventEmitter } from 'node:events'
import { expect, it, vi } from 'vitest'
const runtime = await vi.hoisted(async () => {
    const { createPhaserRuntimeStub } = await import('../support/phaserRuntimeStub')
    return Object.assign(globalThis, { Phaser: createPhaserRuntimeStub() }).Phaser
})
vi.mock('phaser', () => new Proxy({ __esModule: true }, {
    get: (target, key) => key === 'default' ? runtime : key in target ? Reflect.get(target, key) : runtime[key],
    has: () => true,
}))
import { createCombatArena } from '../support/combatArena'
import { Saulo } from '../../src/game/creature/classes/Saulo'
import { Skeleton } from '../../src/game/creature/monsters/Skeleton'
import { Dot } from '../../src/game/objects/StatusEffect/Dot'
import { Hot } from '../../src/game/objects/StatusEffect/Hot'
import { CombatClock } from '../../src/game/systems/CombatClock'
import { SAULO_GAS_CLOUD_DURATION_MS as life, SAULO_GAS_DOT_TICK_RATE_MS as tick, SAULO_GAS_RADIUS as radius,
    SAULO_GAS_EMIT_DISTANCE as distance, SAULO_GAS_EMIT_INTERVAL_MS as interval, calculateSauloPoisonGasTickDamage } from '../../src/game/creature/classes/SauloPoisonGas'

function setup() {
    const {scene, addPlayer, addEnemy} = createCombatArena()
    const events = new EventEmitter()
    Object.assign(scene.grid, { geometry: () => ({ top: 0, cellH: 50, rows: 3 }) })
    Object.assign(scene, {events, combatClock: undefined})
    const unit = addPlayer(new Saulo(scene,'saulo'),0,0)
    const enemy = addEnemy(new Skeleton(scene,'skeleton'),-radius,0)
    const other = addEnemy(new Skeleton(scene,'skeleton'),0,0)
    const stacks = (target = enemy) => [...target.statusEffects].filter(e=>e instanceof Dot)
    const advance = (delta:number) => events.emit('update',0,delta)
    unit.critChance = 0
    unit.target = enemy
    unit.moveLocked = true
    return {scene,unit,enemy,other,advance,stacks}
}

it('uses scene speed once and clears the field on repeated resets', () => {
    const {scene,unit,advance,stacks,enemy,other} = setup()
    Object.assign(scene, {combatClock: new CombatClock(), children: {list: []}})
    const step = (delta: number) => {
        scene.combatClock.advance(delta)
        advance(delta)
    }
    const add = vi.spyOn(scene.add, 'sprite')
    for (const speed of [1, 2, 1]) {
        scene.setGameSpeed(speed)
        unit.update(0, interval)
        const gas = add.mock.results.at(-1)!.value
        step(0)
        step((life - 1) / speed)
        expect(gas.active).toBe(true)
        step(1 / speed)
        expect(gas.active).toBe(false)
        unit.update(0, interval)
        const replacement = add.mock.results.at(-1)!.value
        unit.refreshStats()
        expect(replacement.active).toBe(false)
        enemy.refreshStats()
        other.refreshStats()
        step(life)
        expect(stacks()).toHaveLength(0)
    }
})

it('renews Overdrive without stacking speed or healing and taunts the selected enemy', () => {
    const {unit, enemy} = setup()
    const initial = unit.speed
    unit.health = unit.maxHealth / 2
    const injured = unit.health
    enemy.target = undefined
    unit.castAbility()
    const boosted = unit.speed
    expect(boosted).toBeGreaterThan(initial)
    expect(enemy.target).toBe(unit)
    unit.castAbility()
    expect(unit.speed).toBeCloseTo(boosted)
    const healing = [...unit.statusEffects].filter(effect => effect instanceof Hot)
    expect(healing).toHaveLength(1)
    healing[0].update(healing[0].tickRate / 2)
    expect(unit.health).toBeGreaterThan(injured)
    unit.refreshStats()
    expect(unit.speed).toBeCloseTo(initial)
})

it('invalidates gas on direct round disposal while fighting, before the next pulse', () => {
    const {scene,unit,advance,stacks,other} = setup()
    const register = vi.spyOn(scene, 'onRoundDispose')
    const clock = new CombatClock()
    Object.assign(scene, {combatClock: clock})
    const emit = () => {
        unit.update(0, interval)
        unit.x += distance
        unit.update(0, interval)
    }
    emit()
    scene.disposeRoundResources()
    expect(scene.state).toBe('fighting')
    clock.advance(tick)
    advance(tick)
    expect(stacks()).toHaveLength(0)
    expect(stacks(other)).toHaveLength(0)
    expect(register).toHaveBeenCalledOnce()
    unit.x = 0
    emit()
    expect(register).toHaveBeenCalledTimes(2)
    clock.advance(tick)
    advance(tick)
    expect(stacks(other)).toHaveLength(1)
    scene.disposeRoundResources()
})

it.each(['back','front','both'])('keeps applying after destruction of %s until logical expiration', plane => {
    const {scene,unit,advance,stacks} = setup()
    const add = vi.spyOn(scene.add, 'sprite')
    unit.update(0, interval)
    const gas = add.mock.results.find((_,i) => add.mock.calls[i][2] === 'fx-saulo-poison-gas')!.value
    const front = add.mock.results.find((_,i) => add.mock.calls[i][2] === 'fx-saulo-poison-gas-front')!.value
    if (plane !== 'front') gas.destroy()
    if (plane !== 'back') front.destroy()
    advance(0)
    expect(stacks()).toHaveLength(0)
    advance(life + tick)
    expect(stacks()).toHaveLength(Math.ceil(life / tick) - 1)
    unit.refreshStats()
    advance(tick)
    expect(stacks()).toHaveLength(Math.ceil(life / tick) - 1)
})

it('stops between targets and skips later pulses on direct disposal while still fighting', () => {
    const {scene,unit,advance,enemy,other,stacks} = setup()
    unit.update(0,interval)
    const apply = vi.spyOn(Dot.prototype, 'onApply').mockImplementationOnce(function(this: Dot) {
        expect(this.target).toBe(enemy)
        expect(stacks()).toContain(this)
        scene.disposeRoundResources()
    })
    try {
        advance(tick * 3)
        expect(scene.state).toBe('fighting')
        expect(stacks(other)).toHaveLength(0)
        expect(apply).toHaveBeenCalledOnce()
    } finally { apply.mockRestore() }
})

it('drops remaining targets and pulses when the round ends within a long frame', () => {
    const {scene,unit,advance,other,stacks} = setup()
    unit.update(0,interval)
    const apply = vi.spyOn(Dot.prototype, 'onApply').mockImplementationOnce(() => { scene.state = 'idle' })
    try {
        advance(tick * 3)
        expect(apply).toHaveBeenCalledOnce()
        expect(stacks(other)).toHaveLength(0)
    } finally { apply.mockRestore() }
})

it('applies one stack per pulse across overlaps, includes the radius and allows reentry',()=>{
    const {unit,enemy,other,advance,stacks} = setup()
    unit.update(0,interval)
    unit.x=distance
    unit.update(0,interval)
    advance(tick)
    expect(stacks(other)).toHaveLength(1)
    expect(stacks()).toHaveLength(1)
    enemy.x -= .01
    advance(tick)
    expect(stacks()).toHaveLength(1)
    enemy.x=0
    unit.health=0
    advance(tick)
    expect(stacks()).toHaveLength(2)
    const hit=vi.spyOn(enemy,'takeDamage')
    advance(life)
    const dot=stacks().at(-1)!
    dot.update(tick/2)
    expect(hit).toHaveBeenCalledOnce()
    expect(hit.mock.calls[0].slice(1,3)).toEqual([unit,'poison'])
    expect(hit.mock.calls[0][5]).toBe('Poison Gas')
    expect(dot.tickDamage).toBe(calculateSauloPoisonGasTickDamage(unit.abilityPower))
})
