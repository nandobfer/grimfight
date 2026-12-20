import { expect, it, vi } from 'vitest'
import { Game } from '../../src/game/scenes/Game'
import { RNG } from '../../src/game/tools/RNG'
import { ItemRegistry } from '../../src/game/systems/Items/ItemRegistry'
import { saveItem } from '../../src/game/systems/Items/SavedItem'
import { TraitsRegistry } from '../../src/game/systems/Traits/TraitsRegistry'

const runtime = await vi.hoisted(async () => {
    const { createPhaserRuntimeStub } = await import('../support/phaserRuntimeStub')
    return Object.assign(globalThis, { Phaser: createPhaserRuntimeStub() }).Phaser
})
vi.mock('phaser', () => new Proxy({ default: runtime }, {
    get: (target, key) => key in target ? Reflect.get(target, key) : Reflect.get(runtime, key), has: () => true,
}))

it('rolls once per new copy over the full registry, never for metadata or restoration', () => {
    const scene = Object.create(Game.prototype)
    const pick = vi.spyOn(RNG, 'pick').mockReturnValueOnce('Holy').mockReturnValueOnce('Holy').mockReturnValueOnce('Arcanist')
    const key = 'sinergizer'
    const metadata = ItemRegistry.describe(key)
    const copies = Array.from({ length: 3 }, () => ItemRegistry.create(key, scene, true))
    expect(copies.map(item => item.name)).toEqual(['Sinergizer: Holy', 'Sinergizer: Holy', 'Sinergizer: Arcanist'])
    for (const copy of copies) {
        expect(copy.sprite).toBeFalsy()
        expect(ItemRegistry.categoryOf(copy)).toBe('artifact')
        const restored = ItemRegistry.create(saveItem(copy), scene, true)
        expect(restored.name).toBe(copy.name)
        expect(restored.descriptionLines.join(' ')).toContain(copy.grantedTrait)
    }
    expect(ItemRegistry.describe(key)).toEqual(metadata)
    expect(metadata.name).toBe('Sinergizer')
    expect(pick.mock.calls).toEqual(copies.map(() => [TraitsRegistry.names()]))
    pick.mockRestore()
})
