import { afterEach, expect, it, vi } from 'vitest'
import { nalaArena } from '../support/nalaArena'
import { EventBus } from '../../src/game/tools/EventBus'
import { NALA_SERPENT_DURATION_MS } from '../../src/game/creature/classes/NalaSerpents'
import { NalaSerpentSplashFx } from '../../src/game/fx/NalaSerpentSplashFx'

afterEach(() => {
    EventBus.emit('gamestate', 'idle')
    vi.restoreAllMocks()
})

it.each(['shutdown','destroy','idle','expiry','reset','inactive','owner','zone'])('releases every flight once on %s', reason => {
    const { zones, parts, timers, overlaps, events, nala, impacts } = nalaArena()
    expect(parts).toHaveLength(zones.length * 6)
    expect(timers).toHaveLength(zones.length)
    expect(timers.every(t => t.delay === NALA_SERPENT_DURATION_MS)).toBe(true)
    switch (reason) {
        case 'idle': EventBus.emit('gamestate','idle'); break
        case 'expiry': timers.forEach(t => t.callback()); break
        case 'reset': nala.refreshStats(); break
        case 'inactive': nala.active = false; events.emit('update',0,16); break
        case 'owner': nala.emit('destroy'); break
        case 'zone': zones.forEach(z => z.destroy()); break
        default: events.emit(reason)
    }
    expect(overlaps.every(o => o.destroyed)).toBe(true)
    expect([...parts,...zones].every(o => !o.active)).toBe(true)
    for (const key of ['update','postupdate','shutdown','destroy']) expect(events.listenerCount(key)).toBe(0)
    timers.forEach(t => { t.callback(); expect(t.remove).toHaveBeenCalledExactlyOnceWith(false) })
    expect(impacts.some(o => o instanceof NalaSerpentSplashFx)).toBe(false)
})

it.each(['animationstop', 'animationcomplete', 'idle'])('ends the detached splash on %s', event => {
    const { scene } = nalaArena()
    const splash = new NalaSerpentSplashFx(scene, 23, 14, .4, 12)
    expect(splash.body?.enable).toBe(false)
    if (event === 'idle') EventBus.emit('gamestate','idle')
    else splash.emit(event)
    expect(splash.active).toBe(false)
    expect(splash.lifecycle.isReleased).toBe(true)
})
