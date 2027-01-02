import type { CharacterDto } from "../../creature/character/Character"
import type { StoreItem } from "../../creature/character/CharacterStore"
import type { Augment } from "../Augment/Augment"
import type { GameRecord } from "../GameRecord"
import { isSavedItem, itemKey, type SavedItem } from "../Items/SavedItem"
import { readConfiguration, type RunConfiguration } from "./RunConfiguration"
import { isItemChoiceFloor, type PendingItemChoices, STARTING_PLAYER_GOLD, STARTING_PLAYER_LIVES } from "./RunProgression"
import { STORE_PRD_MAX_MISSES } from "../../creature/character/StoreReroll"

/**
 * Pure sanitizers for the run keys read from local storage. Saves written by older versions
 * (or cut short) may miss fields, hold content that no longer exists or carry invalid numbers.
 * Each sanitizer fixes field by field and drops only the invalid entry, never the valid
 * records around it, and reports whether anything changed so the caller can repair the save.
 */

/** Which saved names still exist in the game. */
import {validGuard} from "../../creature/classes/serginho/ShadowState"
export interface RunCatalog {
    hasMonster?(key:string):boolean
    hasItem(key: string): boolean
    hasTrait(name: string): boolean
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

/**
 * Saved shape of an augment: its registry name plus the fields restored onto a fresh instance.
 * A field that is missing keeps the value the instance starts with.
 */
export type SavedAugment = { name: string } & Partial<Pick<Augment, "description" | "chosenFloor" | "values" | "descriptionValues" | "color">>

export interface SavedProgress {
    configuration: RunConfiguration
    playerLives: number
    playerGold: number
    floor: number
    version?: string
    playerAugments: SavedAugment[]
    enemyAugments: SavedAugment[]
    availableItems: SavedItem[]
    claimedItemChoiceFloors: number[]
    pendingItemChoices?: PendingItemChoices
    /** Consecutive store refreshes without a relevant offer; missing on older saves. */
    storePrdMisses?: number
    record?: GameRecord
    /** Identity of the run; missing on saves written before it existed. */
    runId?: string
}

export const FIRST_FLOOR = 1

/** Values used for a progress field that is missing or invalid. */
export function defaultProgress(): SavedProgress {
    return {
        configuration: readConfiguration(undefined).value,
        floor: FIRST_FLOOR,
        playerGold: STARTING_PLAYER_GOLD,
        playerLives: STARTING_PLAYER_LIVES,
        playerAugments: [],
        enemyAugments: [],
        availableItems: [],
        claimedItemChoiceFloors: [],
        storePrdMisses: 0,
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
    let changed = false
    for (const entry of raw) {
        if (isRecord(entry) && typeof entry.name === "string" && catalog.hasAugment(entry.name)) {
            const augment = sanitizeAugment(entry, entry.name, `${field}:${entry.name}`, dropped)
            changed ||= augment.changed
            value.push(augment.value)
        } else {
            dropped.push(`${field}:${isRecord(entry) ? String(entry.name) : String(entry)}`)
            changed = true
        }
    }
    return { value, changed }
}

function isTokenValue(value: unknown): boolean {
    if (!isRecord(value)) return false
    if (typeof value.value !== "string" && !isFiniteNumber(value.value)) return false
    if (value.color !== undefined && typeof value.color !== "string") return false
    return value.weight === undefined || typeof value.weight === "string" || isFiniteNumber(value.weight)
}

/**
 * One saved augment of a registered kind. Every field an augment reads is checked: an invalid
 * field (or an invalid entry of its numbers or description tokens) is left out, so the fresh
 * instance keeps its own value for it, and the valid fields are kept as saved.
 */
function sanitizeAugment(entry: Record<string, unknown>, name: string, label: string, dropped: string[]): { value: SavedAugment; changed: boolean } {
    const value: SavedAugment = { name }
    let changed = false
    const drop = (field: string) => {
        dropped.push(`${label}:${field}`)
        changed = true
    }

    if (entry.chosenFloor !== undefined) {
        if (typeof entry.chosenFloor === "number" && Number.isInteger(entry.chosenFloor) && entry.chosenFloor >= 0) value.chosenFloor = entry.chosenFloor
        else drop("chosenFloor")
    }
    if (entry.description !== undefined) {
        if (typeof entry.description === "string") value.description = entry.description
        else drop("description")
    }
    if (entry.color !== undefined) {
        if (typeof entry.color === "string") value.color = entry.color as SavedAugment["color"]
        else drop("color")
    }

    if (entry.values !== undefined) {
        if (isRecord(entry.values)) {
            const numbers: Record<string, number> = {}
            for (const [key, number] of Object.entries(entry.values)) {
                if (isFiniteNumber(number)) numbers[key] = number
                else drop(`values.${key}`)
            }
            value.values = numbers as SavedAugment["values"]
        } else {
            drop("values")
        }
    }

    if (entry.descriptionValues !== undefined) {
        if (isRecord(entry.descriptionValues)) {
            const tokens: Record<string, unknown> = {}
            for (const [key, token] of Object.entries(entry.descriptionValues)) {
                if (isTokenValue(token)) tokens[key] = token
                else drop(`descriptionValues.${key}`)
            }
            value.descriptionValues = tokens as SavedAugment["descriptionValues"]
        } else {
            drop("descriptionValues")
        }
    }

    return { value, changed }
}

function sanitizeItemKeys(raw: unknown, field: string, catalog: RunCatalog, dropped: string[]): { value: SavedItem[]; changed: boolean } {
    if (raw === undefined) return { value: [], changed: false }
    if (!Array.isArray(raw)) {
        dropped.push(field)
        return { value: [], changed: true }
    }

    const value: SavedItem[] = []
    for (const entry of raw) {
        if (isSavedItem(entry) && catalog.hasItem(itemKey(entry)) &&
            (typeof entry === "string" || catalog.hasTrait(entry.trait))) value.push(entry)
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

    const configuration = readConfiguration(raw.configuration)
    value.configuration = configuration.value
    let changed = configuration.changed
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

    if (raw.storePrdMisses !== undefined) {
        const misses = raw.storePrdMisses
        if (typeof misses === "number" && Number.isInteger(misses) && misses >= 0 && misses <= STORE_PRD_MAX_MISSES) {
            value.storePrdMisses = misses
        } else {
            dropped.push("storePrdMisses")
            changed = true
        }
    }

    if (typeof raw.version === "string") value.version = raw.version
    if (typeof raw.runId === "string" && raw.runId.length > 0) value.runId = raw.runId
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

    if (raw.pendingItemChoices !== undefined) {
        const choices = raw.pendingItemChoices
        if (isRecord(choices)) {
            for (const source of ["floor", "augment"] as const) {
                const offer = choices[source]
                if (offer === undefined) continue
                const eligible = source === "floor"
                    ? isItemChoiceFloor(value.floor) && !value.claimedItemChoiceFloors.includes(value.floor)
                    : value.playerAugments.some(a => a.name === "anvil" && a.chosenFloor === value.floor)
                if (!eligible || !isRecord(offer) || offer.floor !== value.floor || typeof offer.id !== "string" || !offer.id.trim()) {
                    dropped.push(`pendingItemChoices.${source}`)
                    changed = true
                    continue
                }
                const items = sanitizeItemKeys(offer.keys, `pendingItemChoices.${source}`, catalog, dropped)
                const unique = new Map<string, SavedItem>()
                for (const item of items.value) if (!unique.has(itemKey(item))) unique.set(itemKey(item), item)
                const keys = [...unique.values()]
                changed ||= items.changed || keys.length !== items.value.length
                if (keys.length) {
                    value.pendingItemChoices ??= {}
                    value.pendingItemChoices[source] = { id: offer.id, floor: value.floor, keys }
                } else changed = true
            }
        } else {
            dropped.push("pendingItemChoices")
            changed = true
        }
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
        value: { id: raw.id, name: raw.name, level, boardX, boardY, items: items.value, baseCritDamageMultiplier, abilityDescription,
            ...(raw.name==="serginho" && validGuard(raw.guard,n=>!!catalog.hasMonster?.(n),k=>catalog.hasItem(k))?{guard:raw.guard}:{}),
            ...(raw.name==="silvano"?{formation:readFormation(raw.formation)}:{}) },
        changed,
        dropped,
    }
}
import {readFormation} from "../../creature/character/BeastPlacement"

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
