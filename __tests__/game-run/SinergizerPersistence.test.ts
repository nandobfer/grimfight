import { expect, it } from 'vitest'
import { RunPersistence } from '../../src/game/systems/Run/RunPersistence'
import { RunProgression, ITEM_CHOICE_FLOOR_INTERVAL } from '../../src/game/systems/Run/RunProgression'
import { defaultProgress, sanitizeProgress, sanitizeCharacterDtos } from '../../src/game/systems/Run/RunSaveSchema'
import { saveItem } from '../../src/game/systems/Items/SavedItem'

const catalog = {
    hasItem: (key: string) => ['sinergizer', 'sword'].includes(key),
    hasTrait: (name: string) => ['Holy', 'Arcanist'].includes(name),
    hasAugment: (name: string) => name === 'anvil',
    hasCharacter: () => true,
}
const holy = { key: 'sinergizer', grantedTrait: 'Holy' }
const arcane = { key: 'sinergizer', grantedTrait: 'Arcanist' }

it('reads the final bag, equipment and both independent offers after interrupted commit and recovery', () => {
    const data = new Map<string, string>()
    let failed = true
    const storage = {
        getItem: (key: string) => data.get(key) ?? null,
        setItem(key: string, value: string) {
            if (key === 'characters' && failed) throw new Error('interrupted')
            data.set(key, value)
        },
        removeItem: (key: string) => data.delete(key),
    }
    const writer = new RunPersistence(() => storage)
    const bag = [holy, holy, arcane]
    const units = ['maximus','grok'].map(name => ({ name, id: name, level: 1, boardX: 0, boardY: 0,
        items: name === 'maximus' ? [arcane] : [] }))
    const run = new RunProgression()
    const floor = run.floor = ITEM_CHOICE_FLOOR_INTERVAL
    const first = run.offerItemChoice([saveItem(holy)])
    const second = run.offerItemChoice([saveItem(arcane)], 'augment')
    writer.batch(() => {
        writer.request('characters', () => JSON.stringify(units.map(u => ({ ...u, items: u.items.map(saveItem) }))))
        writer.request('progress', () => JSON.stringify({ ...defaultProgress(), floor,
            availableItems: bag.map(saveItem), pendingItemChoices: run.pendingItemChoices,
            playerAugments: [{ name: 'anvil', chosenFloor: floor, description: '', values: {}, descriptionValues: {} }],
        }))
        bag.reverse()
        units[1].items.push(units[0].items.pop()!)
        expect(data.size).toBe(0)
    })
    expect(data.has('characters')).toBe(false)
    failed = false
    const reader = new RunPersistence(() => storage)
    reader.recover()
    expect(data.has('characters')).toBe(true)
    const saved = sanitizeCharacterDtos(reader.read('characters').value, catalog).value
    expect(saved.map(unit => unit.items)).toEqual([[], [saveItem(arcane)]])
    const progress = sanitizeProgress(reader.read('progress').value, catalog).value
    expect(progress.availableItems).toEqual([arcane,holy,holy].map(saveItem))
    expect(progress.pendingItemChoices).toEqual({ floor: first, augment: second })
    const restored = new RunProgression()
    restored.restore(progress)
    expect(restored.claimItemChoice('floor', second.id, 'sinergizer')).toBe(false)
    expect(restored.nextItemChoice?.keys).toEqual([saveItem(arcane)])
    expect(restored.claimItemChoice('augment', second.id, 'sinergizer')).toBe(true)
    expect(restored.nextItemChoice?.keys).toEqual([saveItem(holy)])
    expect(restored.claimItemChoice('floor', first.id, 'sinergizer')).toBe(true)
})

it('keeps old strings, rejects missing or obsolete traits individually and deduplicates offers by key', () => {
    const floor = ITEM_CHOICE_FLOOR_INTERVAL
    const keys = ['sword', 'sinergizer', { key: 'sinergizer', trait: 'Gone' }, saveItem(holy), saveItem(arcane)]
    const { value } = sanitizeProgress({ ...defaultProgress(), floor, availableItems: keys,
        pendingItemChoices: { floor: { floor, id: 'offer', keys } } }, catalog)
    expect(value.availableItems).toEqual(['sword', saveItem(holy), saveItem(arcane)])
    expect(value.pendingItemChoices?.floor?.keys).toEqual(['sword', saveItem(holy)])
})
