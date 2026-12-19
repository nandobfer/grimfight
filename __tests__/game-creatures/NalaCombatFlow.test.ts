import { afterEach, expect, it, vi } from 'vitest'
import { nalaArena } from '../support/nalaArena'
import { EventBus } from '../../src/game/tools/EventBus'
import { Dot } from '../../src/game/objects/StatusEffect/Dot'
import { PoisonHit } from '../../src/game/fx/PoisonHit'
import { NalaSerpentSplashFx } from '../../src/game/fx/NalaSerpentSplashFx'
import { nalaVisuals } from '../../src/game/fx/visual/EffectVisualRegistry'
import { NALA_SERPENT_COUNT, NALA_SERPENT_HOMING_DELAY_MS, NALA_SERPENT_SPAWN_RISE } from '../../src/game/creature/classes/NalaSerpents'

afterEach(() => {
    EventBus.emit('gamestate', 'idle')
    vi.restoreAllMocks()
})

it('releases one zone per roll, turns towards the current target and reacquires on death', () => {
    const { nala, target, enemy, events, parts, zones, angles } = nalaArena()
    const rng = vi.spyOn(Phaser.Math.RND, 'pick')
    expect(zones).toHaveLength(NALA_SERPENT_COUNT)
    expect(angles).toHaveBeenCalledTimes(zones.length)
    const z = zones[0]
    expect(z.y).toBe(nala.y - NALA_SERPENT_SPAWN_RISE)
    const v = z.body!.velocity
    expect(v.x).toBeGreaterThan(0)
    expect(v.y).toBe(0)
    target.y = 200
    events.emit('update', 0, NALA_SERPENT_HOMING_DELAY_MS - 1)
    expect(v.y).toBe(0)
    events.emit('update', 0, 1)
    expect(v.y).toBeGreaterThan(0)
    const other = enemy()
    other.y = -200
    nala.target = other
    events.emit('update', 0, 16)
    expect(v.y).toBeCloseTo(0)
    other.active = false
    events.emit('update', 0, 16)
    expect(v.y).toBeGreaterThan(0)
    z.setPosition(22, 3)
    events.emit('postupdate')
    expect(parts[5]).toMatchObject({ x: 22, y: 3, visible: true })
    expect(rng).not.toHaveBeenCalled()
    expect(angles).toHaveBeenCalledTimes(zones.length)
    target.active = false
    events.emit('update', 0, 16)
    expect(parts.every(p => !p.active)).toBe(true)
})

it.each([
    { summon: false, failure: undefined },
    { summon: true, failure: undefined },
    { summon: false, failure: 'head' },
    { summon: false, failure: 'tail' },
    { summon: true, failure: 'splash' },
] as const)('intercepts once with independent poison pulses (summon $summon, failed atlas $failure)', ({ summon, failure }) => {
    if (failure) vi.spyOn(nalaVisuals[failure], 'createAnimation').mockImplementation(() => { throw new Error('missing atlas frame') })
    const { scene, target, enemy, zones, overlaps, impacts, parts, timers, events } = nalaArena()
    expect(zones).toHaveLength(NALA_SERPENT_COUNT)
    if (failure === 'head' || failure === 'tail') {
        expect(parts.length).toBeGreaterThan(0)
        expect(parts.every(p => !p.active)).toBe(true)
        expect(events.listenerCount('postupdate')).toBe(0)
        target.y = 200
        events.emit('update', 0, NALA_SERPENT_HOMING_DELAY_MS)
        expect(zones.every(z => z.active && z.body!.velocity.y > 0)).toBe(true)
    }
    const victim = enemy()
    if (summon) {
        scene.enemyTeam.remove(victim)
        scene.enemyTeam.minions.add(victim)
    }
    victim.health = victim.maxHealth = 10000
    const adjacent = target.health
    const text = () => Object.assign(new Phaser.GameObjects.Sprite(scene, 0, 0, ''), {
        text: '', setShadow() { return this }, setText(value: string) { this.text = value; return this },
    })
    const entries: (Phaser.GameObjects.Sprite & Record<'front' | 'back', ReturnType<typeof text>>)[] = []
    Object.assign(scene.add, { text, container() {
        const entry = new Phaser.GameObjects.Sprite(scene, 0, 0, '') as typeof entries[number]
        entries.push(entry)
        return entry
    } })
    const check = (run: () => void, contact: boolean) => {
        const hp = victim.health, count = entries.length, start = impacts.length
        run()
        const loss = hp - victim.health
        expect(loss).toBeGreaterThan(0)
        expect(entries).toHaveLength(count + 1)
        const entry = entries[count]
        expect(entry.visible).toBe(true)
        expect(Math.abs(entry.x-victim.x)).toBeLessThanOrEqual(2)
        expect(entry.y).toBe(victim.y-18)
        for (const layer of [entry.front, entry.back]) expect(layer).toMatchObject({ visible:true, text:String(Math.round(loss)) })
        const added = impacts.slice(start)
        const hits = added.filter(o => o instanceof PoisonHit)
        expect(hits).toHaveLength(1)
        expect(hits[0]).toMatchObject({ visible:true, x:victim.x, y:victim.y, alpha:1 })
        expect(hits[0].scaleX).toBeGreaterThan(0)
        const sprays = added.filter(o => o instanceof NalaSerpentSplashFx)
        expect(sprays).toHaveLength(contact ? 1 : 0)
        if (contact && failure === 'splash') {
            expect(sprays[0].active).toBe(false)
            expect(sprays[0].lifecycle.isReleased).toBe(true)
        } else if (contact) {
            expect(sprays[0]).toMatchObject({ visible:true, x:199, y:2, alpha:1 })
            expect(sprays[0].scaleX).toBeGreaterThan(0)
            sprays[0].emit('animationcomplete')
        }
        hits[0].emit('animationcomplete')
        expect(target.health).toBe(adjacent)
    }
    for (const z of zones.slice(0, 2)) {
        // Arcade runs overlaps before syncing the Zone in postUpdate.
        z.setPosition(194, -1)
        Object.assign(z.body!, { center: { x: 199, y: 2 } })
        const routes = overlaps.filter(o => o.projectile === z)
        expect(routes).toHaveLength(2)
        expect(routes.some(o => o.group === scene.playerTeam)).toBe(false)
        const route = routes.find(o => o.group?.contains(victim))!
        check(() => { route.callback(z, victim); routes[0].callback(z, target) }, true)
        expect(routes.every(o => o.destroyed)).toBe(true)
        expect(z.active).toBe(false)
        expect(timers[zones.indexOf(z)].remove).toHaveBeenCalledExactlyOnceWith(false)
    }
    const dots = [...victim.statusEffects].filter(e => e instanceof Dot)
    expect(dots).toHaveLength(2)
    for (const dot of dots) {
        check(() => dot.update(dot.tickRate / 2), false)
        for (let elapsed = dot.tickRate; elapsed < dot.duration; elapsed += dot.tickRate) check(() => dot.update(dot.tickRate), false)
        dot.update(dot.tickRate / 2)
        expect(dot.active).toBe(false)
    }
    events.emit('shutdown')
    expect([...zones, ...parts].every(o => !o.active)).toBe(true)
    for (const key of ['update', 'postupdate', 'shutdown', 'destroy']) expect(events.listenerCount(key)).toBe(0)
})
