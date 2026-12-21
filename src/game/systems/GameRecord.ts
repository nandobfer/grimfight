import type { CharacterDto } from "../creature/character/Character"
import type { Augment } from "./Augment/Augment"

export interface GameRecordTrait {
    name: string
    stage: number
}

/**
 * A character of a recorded run. `name` is the registry key (portrait, traits); `displayName` is the
 * name the player saw when the run was recorded. Legacy records have no `displayName` and keep
 * showing the key they were saved with: names are never rewritten retroactively.
 */
export type GameRecordCharacter = CharacterDto & { displayName?: string }

/** Name shown for a recorded character: the name recorded with it, or its saved key. */
export function recordedCharacterName(character: GameRecordCharacter): string {
    return character.displayName || character.name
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
