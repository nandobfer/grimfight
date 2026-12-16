import type { CharacterDto } from "../../creature/character/Character"
import type { StoreItem } from "../../creature/character/CharacterStore"
import type { Augment } from "../Augment/Augment"
import type { GameRecord } from "../GameRecord"
import { STARTING_PLAYER_GOLD, STARTING_PLAYER_LIVES } from "./RunProgression"

/**
 * Pure sanitizers for the run keys read from local storage. Saves written by older versions
 * (or cut short) may miss fields, hold content that no longer exists or carry invalid numbers.
 * Each sanitizer fixes field by field and drops only the invalid entry, never the valid
 * records around it, and reports whether anything changed so the caller can repair the save.
 */

/** Which saved names still exist in the game. */
export interface RunCatalog {
    hasItem(key: string): boolean
    hasAugment(name: string): boolean
    hasCharacter(name: string): boolean
}

export interface Sanitized<T> {
    value: T
    /** Whether the value differs from what was read (the save needs a repair). */
    changed: boolean
    /** Human-readable description of every entry or field that was dropped or replaced. */
    dropped: string[]
}

/** Saved shape of an augment: its registry name plus the fields restored onto a fresh instance. */
export type SavedAugment = Augment

export interface SavedProgress {
    playerLives: number
    playerGold: number
    floor: number
    version?: string
    playerAugments: SavedAugment[]
    enemyAugments: SavedAugment[]
    availableItems: string[]
    claimedItemChoiceFloors: number[]
    record?: GameRecord
}

export const FIRST_FLOOR = 1

/** Values used for a progress field that is missing or invalid. */
export function defaultProgress(): SavedProgress {
    return {
        floor: FIRST_FLOOR,
        playerGold: STARTING_PLAYER_GOLD,
        playerLives: STARTING_PLAYER_LIVES,
        playerAugments: [],
        enemyAugments: [],
        availableItems: [],
        claimedItemChoiceFloors: [],
    }
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value)
}

function isPositiveInteger(value: unknown): value is number {
    return typeof value === "number" && Number.isInteger(value) && value >= 1
}

function isFiniteNumber(value: unknown): value is number {
    return typeof value === "number" && Number.isFinite(value)
}

function sanitizeAugments(raw: unknown, field: string, catalog: RunCatalog, dropped: string[]): { value: SavedAugment[]; changed: boolean } {
    if (raw === undefined) return { value: [], changed: false }
    if (!Array.isArray(raw)) {
        dropped.push(field)
        return { value: [], changed: true }
    }

    const value: SavedAugment[] = []
    for (const entry of raw) {
        if (isRecord(entry) && typeof entry.name === "string" && catalog.hasAugment(entry.name)) {
            value.push(entry as unknown as SavedAugment)
        } else {
            dropped.push(`${field}:${isRecord(entry) ? String(entry.name) : String(entry)}`)
        }
    }
    return { value, changed: value.length !== raw.length }
}

function sanitizeItemKeys(raw: unknown, field: string, catalog: RunCatalog, dropped: string[]): { value: string[]; changed: boolean } {
    if (raw === undefined) return { value: [], changed: false }
    if (!Array.isArray(raw)) {
        dropped.push(field)
        return { value: [], changed: true }
    }

    const value: string[] = []
    for (const entry of raw) {
        if (typeof entry === "string" && catalog.hasItem(entry)) value.push(entry)
        else dropped.push(`${field}:${String(entry)}`)
    }
    return { value, changed: value.length !== raw.length }
}

/** Progress read from storage, completed with defaults and stripped of content that no longer exists. */
export function sanitizeProgress(raw: unknown, catalog: RunCatalog): Sanitized<SavedProgress> {
    const value = defaultProgress()
    const dropped: string[] = []
    if (!isRecord(raw)) {
        if (raw !== undefined && raw !== null) dropped.push("progress")
        return { value, changed: raw !== undefined && raw !== null, dropped }
    }

    let changed = false
    const numeric: Array<["floor" | "playerLives" | "playerGold", (input: unknown) => input is number]> = [
        ["floor", isPositiveInteger],
        ["playerLives", isPositiveInteger],
        ["playerGold", isFiniteNumber],
    ]
    for (const [field, isValid] of numeric) {
        const input = raw[field]
        if (isValid(input)) {
            value[field] = input
        } else {
            dropped.push(field)
            changed = true
        }
    }

    if (typeof raw.version === "string") value.version = raw.version
    if (isRecord(raw.record)) value.record = raw.record as unknown as GameRecord

    const items = sanitizeItemKeys(raw.availableItems, "availableItems", catalog, dropped)
    value.availableItems = items.value
    changed ||= items.changed

    const playerAugments = sanitizeAugments(raw.playerAugments, "playerAugments", catalog, dropped)
    value.playerAugments = playerAugments.value
    changed ||= playerAugments.changed

    const enemyAugments = sanitizeAugments(raw.enemyAugments, "enemyAugments", catalog, dropped)
    value.enemyAugments = enemyAugments.value
    changed ||= enemyAugments.changed

    if (raw.claimedItemChoiceFloors !== undefined) {
        const floors = Array.isArray(raw.claimedItemChoiceFloors) ? raw.claimedItemChoiceFloors : []
        const unique = Array.from(new Set(floors.filter(isPositiveInteger)))
        if (!Array.isArray(raw.claimedItemChoiceFloors) || unique.length !== floors.length) {
            dropped.push("claimedItemChoiceFloors")
            changed = true
        }
        value.claimedItemChoiceFloors = unique
    }

    return { value, changed, dropped }
}

/**
 * One saved unit: identity and a registered name are required; a wrong level, position or item
 * list is fixed instead of discarding the unit, and only the items that no longer exist are removed.
 */
export function sanitizeCharacterDto(raw: unknown, catalog: RunCatalog): Sanitized<CharacterDto | undefined> {
    const dropped: string[] = []
    if (!isRecord(raw) || typeof raw.id !== "string" || raw.id.length === 0 || typeof raw.name !== "string" || !catalog.hasCharacter(raw.name)) {
        dropped.push(`character:${isRecord(raw) ? String(raw.name) : String(raw)}`)
        return { value: undefined, changed: true, dropped }
    }

    let changed = false
    const level = isPositiveInteger(raw.level) ? raw.level : 1
    if (level !== raw.level) {
        dropped.push(`${raw.id}:level`)
        changed = true
    }

    const position = (field: "boardX" | "boardY") => {
        const input = raw[field]
        if (isFiniteNumber(input)) return input
        dropped.push(`${raw.id}:${field}`)
        changed = true
        return 0
    }
    const boardX = position("boardX")
    const boardY = position("boardY")

    const items = sanitizeItemKeys(raw.items ?? [], `${raw.id}:items`, catalog, dropped)
    if (items.changed || raw.items === undefined) changed = true

    const baseCritDamageMultiplier = isFiniteNumber(raw.baseCritDamageMultiplier) ? raw.baseCritDamageMultiplier : 0
    const abilityDescription = typeof raw.abilityDescription === "string" ? raw.abilityDescription : ""

    return {
        value: { id: raw.id, name: raw.name, level, boardX, boardY, items: items.value, baseCritDamageMultiplier, abilityDescription },
        changed,
        dropped,
    }
}

/** The saved board: invalid units are dropped one by one, the others are kept (repeated ids included). */
export function sanitizeCharacterDtos(raw: unknown, catalog: RunCatalog): Sanitized<CharacterDto[]> {
    if (raw === undefined || raw === null) return { value: [], changed: false, dropped: [] }
    if (!Array.isArray(raw)) return { value: [], changed: true, dropped: ["characters"] }

    const value: CharacterDto[] = []
    const dropped: string[] = []
    let changed = false
    for (const entry of raw) {
        const result = sanitizeCharacterDto(entry, catalog)
        dropped.push(...result.dropped)
        changed ||= result.changed
        if (result.value) value.push(result.value)
    }
    return { value, changed, dropped }
}

/** Saved store offers: an offer with an invalid unit, cost or flag is dropped; the others stay. */
export function sanitizeStoreItems(raw: unknown, catalog: RunCatalog): Sanitized<StoreItem[]> {
    if (raw === undefined || raw === null) return { value: [], changed: false, dropped: [] }
    if (!Array.isArray(raw)) return { value: [], changed: true, dropped: ["store"] }

    const value: StoreItem[] = []
    const dropped: string[] = []
    let changed = false
    for (const entry of raw) {
        const character = isRecord(entry) ? sanitizeCharacterDto(entry.character, catalog) : undefined
        if (!isRecord(entry) || !character?.value || !isFiniteNumber(entry.cost) || entry.cost < 0 || typeof entry.sold !== "boolean") {
            dropped.push(`offer:${character?.value?.name ?? "invalid"}`)
            changed = true
            continue
        }
        changed ||= character.changed
        value.push({ character: character.value, cost: entry.cost, sold: entry.sold })
    }
    return { value, changed, dropped }
}
