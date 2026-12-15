export interface HydratableCharacter<TDto> {
    loadFromDto(dto: TDto): void
    discard(): void
}

/**
 * The code that created a unit owns its cleanup: when hydration fails after the sprite and
 * body already exist, the partial unit is discarded before the error reaches the caller,
 * so no stray sprite is ever left in the scene outside the team.
 */
export function hydrateOrDiscard<TDto, TCharacter extends HydratableCharacter<TDto>>(character: TCharacter, dto: TDto): TCharacter {
    try {
        character.loadFromDto(dto)
        return character
    } catch (error) {
        character.discard()
        throw error
    }
}
