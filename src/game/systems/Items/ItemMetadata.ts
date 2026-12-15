// src/game/systems/Items/ItemMetadata.ts
//
// Descriptive data of an item (what the tooltip shows) detached from any game
// object: no scene, sprite, border or listeners. Used for merge previews so that
// hovering a recipe never creates or caches a live item.

export interface ItemMetadata {
    readonly key: string
    readonly name: string
    readonly descriptionLines: readonly string[]
}

/** Copies the descriptive fields into a frozen plain object, dropping everything else. */
export function toItemMetadata(source: ItemMetadata): ItemMetadata {
    return Object.freeze({
        key: source.key,
        name: source.name,
        descriptionLines: Object.freeze([...source.descriptionLines]),
    })
}
