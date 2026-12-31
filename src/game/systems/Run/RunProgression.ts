/**
 * Run economy and floor progression, without Phaser: floor, gold, lives, item-choice floors
 * already claimed and the choices currently offered. The scene applies the visible side
 * effects (gold FX, store, loot, floor rebuild, events) through `RunProgressionHost`, and runs
 * every transition inside one persistence batch, so each transition is saved once.
 */

import { itemKey, type SavedItem } from "../Items/SavedItem"

export const STARTING_PLAYER_LIVES = 10
export const STARTING_PLAYER_GOLD = 1

/** Player augments are offered on every multiple of this interval that is not an item-choice floor. */
export const AUGMENT_OFFER_FLOOR_INTERVAL = 5
/** The special item choice (artifact or completed item) is offered on every multiple of this interval. */
export const ITEM_CHOICE_FLOOR_INTERVAL = 10
/** Enemies gain an augment on the floor right after every multiple of this interval. */
export const ENEMY_AUGMENT_FLOOR_INTERVAL = 5

/** Components granted by the first victory of a run. */
export const FIRST_FLOOR_LOOT = 3
/** Floors that are multiples of this interval always grant one extra component. */
export const LOOT_MILESTONE_FLOOR_INTERVAL = 10
export const LOOT_MILESTONE_COMPONENTS = 1
/** Independent chances, after every other victory, of one more component. */
export const VICTORY_LOOT_ROLLS = 3
export const VICTORY_LOOT_CHANCE_PERCENT = 3

export function isAugmentOfferFloor(floor: number): boolean {
    return floor % AUGMENT_OFFER_FLOOR_INTERVAL === 0 && !isItemChoiceFloor(floor)
}

export function isItemChoiceFloor(floor: number): boolean {
    return floor % ITEM_CHOICE_FLOOR_INTERVAL === 0
}

export function isEnemyAugmentFloor(floor: number): boolean {
    return floor !== 1 && (floor - 1) % ENEMY_AUGMENT_FLOOR_INTERVAL === 0
}

/**
 * Victory loot of a floor. Each grant happens as soon as it is decided, in the same order as
 * the rolls, so a seeded random source produces the same items as before.
 * `rollPercent` returns an integer from 1 to 100.
 */
export function grantVictoryLoot(floor: number, rollPercent: () => number, grant: (components: number) => void): void {
    if (floor === 1) {
        grant(FIRST_FLOOR_LOOT)
        return
    }

    if (floor % LOOT_MILESTONE_FLOOR_INTERVAL === 0) {
        grant(LOOT_MILESTONE_COMPONENTS)
    }

    for (let roll = 1; roll <= VICTORY_LOOT_ROLLS; roll++) {
        if (rollPercent() <= VICTORY_LOOT_CHANCE_PERCENT) grant(1)
    }
}

/** Anything that records the floor it was chosen on (augments). */
export interface FloorChoice {
    chosenFloor: number
}

function chosenOn(floor: number, choices: Iterable<FloorChoice>): boolean {
    for (const choice of choices) {
        if (choice.chosenFloor === floor) return true
    }
    return false
}

/** Side effects of the progression, applied by the scene. */
export interface RunProgressionHost {
    isDebugSessionActive(): boolean
    /** Victory gold (with the fast bonus), boss-floor lives and the free store refresh. */
    grantVictoryReward(floor: number, fastVictory: boolean): void
    /** A random number from 1 to 100 for the victory loot rolls. */
    rollLootPercent(): number
    grantLoot(components: number): void
    changeLives(lives: number): void
    grantDefeatConsolation(floor: number): void
    /** Clears the defeated floor and builds the encounter of `floor`. */
    advanceToFloor(floor: number): void
    /** Back to preparation on the same floor after a defeat. */
    resetFloor(): void
    /** Last life lost: record and restart the run. */
    endRun(): void
    saveProgress(): void
    /** The offered augments and item choice stopped being valid (next floor, new or reloaded run). */
    offersExpired?(): void
}

/** Independent anvil rewards available during preparation. */
export type ItemChoiceSource = "floor" | "augment"
export interface ItemChoice {
    readonly id: string
    readonly floor: number
    readonly keys: readonly SavedItem[]
}
export type PendingItemChoices = Partial<Record<ItemChoiceSource, ItemChoice>>

/** Progress fields restored from a save. */
export interface RunProgressState {
    pendingItemChoices?: PendingItemChoices
    floor: number
    playerGold: number
    playerLives: number
    claimedItemChoiceFloors: Iterable<number>
    /** Consecutive store refreshes without a relevant offer (missing on older saves). */
    storePrdMisses?: number
    /** Missing on saves written before runs had an identity: the current one is kept. */
    runId?: string
}

/** A new identity for a run (records are kept once per run). */
export function createRunId(): string {
    const random = globalThis.crypto?.randomUUID?.()
    return random ?? `run-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`
}

export type RoundLossResult = "continue" | "game-over"

interface PendingOffer<T> {
    floor: number
    offers: readonly T[]
}

export class RunProgression {
    floor = 1
    gold = STARTING_PLAYER_GOLD
    lives = STARTING_PLAYER_LIVES
    claimedItemChoiceFloors = new Set<number>()
    storePrdMisses = 0
    runId: string

    private augmentOffer?: PendingOffer<unknown> & { rerolled: Set<number> }
    private itemChoices: PendingItemChoices = {}

    constructor(
        private readonly host?: RunProgressionHost,
        private readonly createId: () => string = createRunId
    ) {
        this.runId = createId()
    }

    /** Floor whose special item choice is waiting for the player, if any. */
    get pendingItemChoiceFloor(): number | undefined {
        return this.itemChoices.floor?.floor
    }

    get pendingItemChoiceKeys(): readonly string[] {
        return this.itemChoices.floor?.keys.map(itemKey) ?? []
    }

    get pendingItemChoices(): PendingItemChoices | undefined {
        const { floor, augment } = this.itemChoices
        return floor || augment ? { floor, augment } : undefined
    }

    get nextItemChoice() {
        for (const source of ["augment", "floor"] as const) {
            const offer = this.itemChoices[source]
            if (offer?.floor === this.floor) return { source, ...offer }
        }
    }

    /** Whether augments are currently offered to the player. */
    get hasAugmentOffer(): boolean {
        return this.augmentOffer !== undefined && this.augmentOffer.floor === this.floor
    }

    /** Back to the start of a new run. */
    startNewRun(): void {
        this.floor = 1
        this.gold = STARTING_PLAYER_GOLD
        this.lives = STARTING_PLAYER_LIVES
        this.claimedItemChoiceFloors = new Set()
        this.storePrdMisses = 0
        this.runId = this.createId()
        this.clearPendingChoices()
    }

    restore(state: RunProgressState): void {
        this.floor = state.floor
        this.gold = state.playerGold
        this.lives = state.playerLives
        this.claimedItemChoiceFloors = new Set(state.claimedItemChoiceFloors)
        this.storePrdMisses = state.storePrdMisses ?? 0
        if (state.runId) this.runId = state.runId
        this.clearPendingChoices()
        this.itemChoices = { ...state.pendingItemChoices }
    }

    /**
     * Victory over the current floor: reward, loot, next floor. Choices offered on the defeated
     * floor stop being valid (a floor that was not claimed reopens when it is reached again).
     */
    completeFloor(fastVictory: boolean): void {
        const host = this.requireHost()
        const floor = this.floor

        host.grantVictoryReward(floor, fastVictory)
        if (!host.isDebugSessionActive()) {
            grantVictoryLoot(floor, () => host.rollLootPercent(), (components) => host.grantLoot(components))
        }

        this.clearPendingChoices()
        this.floor = floor + 1
        host.advanceToFloor(this.floor)
        host.saveProgress()
    }

    /** Defeat: one life less; the last one ends the run, otherwise the floor is played again. */
    loseRound(): RoundLossResult {
        const host = this.requireHost()
        host.changeLives(this.lives - 1)

        if (this.lives <= 0) {
            host.endRun()
            return "game-over"
        }

        host.grantDefeatConsolation(this.floor)
        host.resetFloor()
        host.saveProgress()
        return "continue"
    }

    augmentOfferDue(playerAugments: Iterable<FloorChoice>): boolean {
        return isAugmentOfferFloor(this.floor) && !chosenOn(this.floor, playerAugments)
    }

    enemyAugmentDue(enemyAugments: Iterable<FloorChoice>): boolean {
        return isEnemyAugmentFloor(this.floor) && !chosenOn(this.floor, enemyAugments)
    }

    itemChoiceDue(): boolean {
        return isItemChoiceFloor(this.floor) && !this.claimedItemChoiceFloors.has(this.floor)
    }

    /** A reroll replaces the array, so an earlier view retains its original slots. */
    get pendingAugments() {
        const offer = this.augmentOffer
        if (!offer || offer.floor !== this.floor) return undefined
        return { offers: offer.offers, rerolled: [...offer.rerolled] }
    }

    /** Augments shown to the player for the current floor; a new offer replaces the previous one. */
    offerAugments<T>(offers: readonly T[], rerolled: readonly number[] = []): void {
        this.augmentOffer = { floor: this.floor, offers, rerolled: new Set(rerolled) }
    }

    /** Draw only after validating the displayed slot, so stale requests consume no randomness. */
    rerollAugment<T>(index: number, current: T, draw: () => T): T | undefined {
        const pending = this.augmentOffer
        if (!pending || pending.floor !== this.floor || pending.rerolled.has(index)) return undefined
        if (!Number.isInteger(index) || index < 0 || index >= pending.offers.length || pending.offers[index] !== current) return undefined

        const replacement = draw()
        pending.offers = pending.offers.map((offer, i) => i === index ? replacement : offer)
        pending.rerolled.add(index)
        return replacement
    }

    /** Accepts one augment of the current offer, once. */
    takeAugmentOffer(offer: unknown): boolean {
        const pending = this.augmentOffer
        if (!pending || pending.floor !== this.floor || !pending.offers.includes(offer)) return false
        this.augmentOffer = undefined
        return true
    }

    offerItemChoice(keys: readonly SavedItem[], source: ItemChoiceSource = "floor"): ItemChoice {
        const existing = this.itemChoices[source]
        if (existing?.floor === this.floor) return existing
        const offer = { floor: this.floor, id: createRunId(), keys: [...keys] }
        this.itemChoices[source] = offer
        return offer
    }

    claimItemChoice(source: ItemChoiceSource, id: string, key: string): boolean {
        const pending = this.itemChoices[source]
        if (!pending || pending.floor !== this.floor || pending.id !== id || !pending.keys.some(item => itemKey(item) === key)) return false
        if (source === "floor") {
            if (this.claimedItemChoiceFloors.has(pending.floor)) return false
            this.claimedItemChoiceFloors.add(pending.floor)
        }
        delete this.itemChoices[source]
        return true
    }

    private clearPendingChoices(): void {
        this.augmentOffer = undefined
        this.itemChoices = {}
        this.host?.offersExpired?.()
    }

    private requireHost(): RunProgressionHost {
        if (!this.host) throw new Error("RunProgression has no host for transitions")
        return this.host
    }
}
