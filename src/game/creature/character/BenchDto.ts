import type { CharacterDto } from "./Character"

// Bench DTOs never carry equipment: items always go back to the backpack when a unit is
// stored. Old saves wrote the item list too, after those items had already been returned,
// so loading strips them instead of recreating copies.

export interface SanitizedBench {
    characters: CharacterDto[]
    changed: boolean
}

export function toBenchDto(dto: CharacterDto): CharacterDto {
    return { ...dto, boardX: 0, boardY: 0, items: [] }
}

function isCharacterDto(value: unknown): value is CharacterDto {
    if (!value || typeof value !== "object") return false
    const candidate = value as Partial<CharacterDto>
    return (
        typeof candidate.id === "string" &&
        candidate.id.length > 0 &&
        typeof candidate.name === "string" &&
        candidate.name.length > 0 &&
        typeof candidate.level === "number" &&
        Number.isFinite(candidate.level)
    )
}

function isAlreadyClean(dto: CharacterDto) {
    return Array.isArray(dto.items) && dto.items.length === 0 && dto.boardX === 0 && dto.boardY === 0
}

/**
 * Drops malformed entries (and, with `isKnownName`, units that no longer exist), strips items, and
 * removes repeated ids or ids already on the board.
 */
export function sanitizeBenchDtos(raw: unknown, boardIds: Iterable<string> = [], isKnownName: (name: string) => boolean = () => true): SanitizedBench {
    if (!Array.isArray(raw)) return { characters: [], changed: raw !== null && raw !== undefined }

    const onBoard = new Set(boardIds)
    const seen = new Set<string>()
    const characters: CharacterDto[] = []
    let changed = false

    for (const entry of raw) {
        if (!isCharacterDto(entry) || !isKnownName(entry.name) || seen.has(entry.id) || onBoard.has(entry.id)) {
            changed = true
            continue
        }

        seen.add(entry.id)
        if (!isAlreadyClean(entry)) changed = true
        characters.push(toBenchDto(entry))
    }

    return { characters, changed }
}
