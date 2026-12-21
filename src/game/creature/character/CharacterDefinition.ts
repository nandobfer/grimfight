import type { Game } from "../../scenes/Game"
import { resolveCreatureProfile, type CreatureProfile } from "../CreatureProfile"
import type { Character, CharacterDto } from "./Character"
import { buildCharacterSheet, type CharacterSheet } from "./CharacterSheet"
import { characterDisplayName } from "../CharacterDisplayName"

/** A registered playable class: constructor plus the static members the definition reads. */
export type CharacterClass = (new (scene: Game, name: string, id: string, boardX?: number, boardY?: number) => Character) & {
    describeAbility(sheet: CharacterSheet): string
}

/**
 * Lightweight view of a registered character: everything the store and bench merges need
 * (stats per level, description, offer DTO) without building the combatant.
 */
export class CharacterDefinition {
    private resolvedProfile?: Readonly<CreatureProfile>

    constructor(
        readonly name: string,
        readonly ctor: CharacterClass
    ) {}

    /** Name the player sees; `name` stays the registry key. */
    get displayName(): string {
        return characterDisplayName(this.name)
    }

    get profile(): Readonly<CreatureProfile> {
        this.resolvedProfile ??= Object.freeze(resolveCreatureProfile(this.ctor))
        return this.resolvedProfile
    }

    /** Stats of a fresh unit at `level`, off the board, without team, items or traits. */
    sheet(level: number): CharacterSheet {
        return buildCharacterSheet(this.name, this.profile, level)
    }

    describe(level: number): string {
        return this.ctor.describeAbility(this.sheet(level))
    }

    /** The DTO a fresh unit of this class reports at `level` (same shape as `Character.getDto`). */
    offerDto(id: string, level: number): CharacterDto {
        return {
            level,
            boardX: 0,
            boardY: 0,
            id,
            name: this.name,
            abilityDescription: this.describe(level),
            baseCritDamageMultiplier: this.profile.baseCritDamageMultiplier,
            items: [],
        }
    }
}
