import { vi } from 'vitest'
const runtime = await vi.hoisted(async () => {
    const { createPhaserRuntimeStub } = await import('./phaserRuntimeStub')
    return Object.assign(globalThis, { Phaser: createPhaserRuntimeStub() }).Phaser
})
vi.mock('phaser', () => new Proxy({ __esModule: true }, {
    get: (target, key) => key === 'default' ? runtime : key in target ? Reflect.get(target, key) : runtime[key],
    has: () => true,
}))
import { EventEmitter } from 'node:events'
import { Game } from '../../src/game/scenes/Game'
import { Nala } from '../../src/game/creature/classes/Nala'
import { Skeleton } from '../../src/game/creature/monsters/Skeleton'
import { createCombatArena } from './combatArena'

export function nalaArena() {
    const { scene, addPlayer, addEnemy, overlaps } = createCombatArena()
    const events = new EventEmitter()
    Object.assign(scene, { events, combatClock: undefined })
    const nala = addPlayer(new Nala(scene, 'nala'), 0, 0)
    const enemy = () => addEnemy(new Skeleton(scene, 'skeleton'), 200, 0)
    const target = enemy()
    nala.target = target
    const parts: Phaser.GameObjects.Sprite[] = [], impacts: unknown[] = []
    const timers: { delay: number; callback: () => void; remove: ReturnType<typeof vi.fn> }[] = []
    scene.onHitFx = Game.prototype.onHitFx.bind(scene)
    Object.assign(scene.time, { addEvent(config: { delay: number; callback: () => void }) {
        const timer = { ...config, remove: vi.fn() }
        timers.push(timer)
        return timer
    } })
    Object.assign(scene.add, {
        existing: (o: unknown) => impacts.push(o),
        sprite(x: number, y: number, key: string) {
            const sprite = new Phaser.GameObjects.Sprite(scene, x, y, key)
            parts.push(sprite)
            return sprite
        },
        zone: (x: number, y: number) => new Phaser.GameObjects.Sprite(scene, x, y, 'zone'),
    })
    const angles = vi.spyOn(Phaser.Math, 'FloatBetween').mockImplementation((min, max) => (min + max) / 2)
    Object.assign(Phaser.Math.Angle, { RotateTo: (a: number, b: number, limit: number) => a + Math.max(-limit, Math.min(limit, b-a)) })
    nala.castAbility()
    const zones = [...new Set(overlaps.map(o => o.projectile as Phaser.Physics.Arcade.Sprite))]
    return { scene, nala, target, enemy, zones, angles, events, overlaps, parts, impacts, timers }
}
