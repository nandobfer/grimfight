import type { CharacterDto } from "../creature/character/Character"
import type { Augment } from "./Augment/Augment"
import { characterDisplayName } from "../creature/CharacterDisplayName"

export interface GameRecordTrait {
    name: string
    stage: number
}

/**
 * A character of a recorded run. `name` is the registry key (portrait, traits); `displayName` is the
 * name the player saw when the run was recorded, and `itemNames` the names of its items at that time,
 * in the order of `items`. Legacy records have neither and keep showing the keys they were saved with:
 * names are never rewritten retroactively.
 */
export type GameRecordCharacter = CharacterDto & { displayName?: string; itemNames?: string[] }

/** A character as recorded at the end of a run, with the names the player saw. */
export function recordCharacter(character: CharacterDto, itemName: (key: string) => string): GameRecordCharacter {
    return {
        ...character,
        displayName: characterDisplayName(character.name),
        itemNames: character.items.map((item) => itemName(typeof item === "string" ? item : item.key)),
    }
}

/** Name shown for a recorded character: the name recorded with it, or its saved key. */
export function recordedCharacterName(character: GameRecordCharacter): string {
    return character.displayName || character.name
}

/** Name shown for a recorded item: the name recorded with it, or its saved key. */
export function recordedItemName(character: GameRecordCharacter, index: number): string {
    const item = character.items[index]
    return character.itemNames?.[index] || (typeof item === "string" ? item : (item?.key ?? ""))
}

export class GameRecord {
    finishedAt: number
    floor: number
    comp: GameRecordCharacter[]
    augments: Augment[]
    /** Missing on legacy saves; an empty snapshot means no traits were active. */
    traits?: GameRecordTrait[]
    /** Identity of the run: a run is recorded once even if its end is saved again. Missing on legacy records. */
    runId?: string
}
