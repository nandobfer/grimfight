import { Game } from "../../scenes/Game"
import { EventBus } from "../../tools/EventBus"
import { RNG } from "../../tools/RNG"
import { readRunKey, repairRunWrite, requestRunWrite, runBatch } from "../../systems/Run/RunPersistence"
import { RunCatalog, sanitizeStoreItems } from "../../systems/Run/RunSaveSchema"
import { isPreparing } from "../../systems/Run/Preparation"
import { CharacterRegistry } from "../CharacterRegistry"
import { Character, CharacterDto } from "./Character"
import { PlayerTeam } from "./PlayerTeam"
import { PAID_REROLL_COST } from "./StoreReroll"
import { cellToCenter, confirmedCell, isAllowedCell, sameCell, type BoardCell } from "./BoardPlacement"

export type PurchaseDestination = { kind: "board"; cell: BoardCell } | { kind: "bench" }

const MAX_ITEMS_IN_STORE = 5

export interface StoreItem {
    character: CharacterDto
    cost: number
    sold: boolean
}

const BASE_COST = 1

export class CharacterStore {
    team: PlayerTeam
    items: StoreItem[] = []
    scene: Game

    constructor(team: PlayerTeam) {
        this.team = team
        this.scene = team.scene
    }

    /**
     * New offers. The free refresh comes with rewards and new runs; the paid reroll is the
     * player's and, like the whole store, is refused during combat. Returns whether it shuffled.
     */
    shuffle(free = true): boolean {
        if (!free && (!isPreparing(this.scene) || this.scene.playerGold < PAID_REROLL_COST)) return false

        runBatch(this.scene, () => this.rollOffers(free))
        return true
    }

    private rollOffers(free: boolean) {
        this.items = []
        const highestPossibleLevel = Math.max(1, this.team.getHighestLevelChar(), this.team.bench.getHighestLevelChar())

        // Offers come from lightweight definitions: no combatant is built to price or describe them.
        for (let index = 1; index <= MAX_ITEMS_IN_STORE; index++) {
            const definition = CharacterRegistry.randomDefinition()
            const id = RNG.uuid()
            const targetLevel = RNG.characterLevel(highestPossibleLevel)
            const dto = definition.offerDto(id, targetLevel)
            this.items.push({ character: dto, cost: this.getCost(dto.level), sold: false })
        }

        if (!free) {
            this.scene.changePlayerGold(this.scene.playerGold - PAID_REROLL_COST)
        }

        if (!this.scene.isHydratingSavedRun) EventBus.emit("character-store", this.items)
        this.save()
    }

    /** Persists the offers (written once per batch, with the offers as they are at that moment). */
    save() {
        requestRunWrite(this.scene, "store", () => JSON.stringify(this.items))
    }

    /**
     * Restores the saved offers (called by the scene while it loads the run). Invalid offers are
     * dropped one by one; a missing, unreadable or empty store gets new free offers. Either fix is
     * written back as a repair.
     */
    load(catalog?: RunCatalog) {
        const saved = readRunKey(this.scene, "store")
        let repaired = false
        if (saved.status === "ok") {
            const sanitized = catalog
                ? sanitizeStoreItems(saved.value, catalog)
                : { value: Array.isArray(saved.value) ? (saved.value as StoreItem[]) : [], changed: false }
            // Keep the original order and sold slots, just as in a normal roll.
            this.items = sanitized.value.slice(0, MAX_ITEMS_IN_STORE)
            repaired = sanitized.changed || sanitized.value.length > MAX_ITEMS_IN_STORE
        }

        if (this.items.length === 0) {
            this.rollOffers(true)
            repaired = true
        } else if (!this.scene.isHydratingSavedRun) {
            EventBus.emit("character-store", this.items)
        }

        if (repaired) repairRunWrite(this.scene, "store", () => JSON.stringify(this.items))
    }

    /** Publish only after the board and bench have their final restored IDs. */
    finishLoad() {
        let repaired = false
        for (const item of this.items) {
            if (item.sold || !this.isConsumed(item)) continue
            item.sold = true
            repaired = true
        }
        if (repaired) repairRunWrite(this.scene, "store", () => JSON.stringify(this.items))
        EventBus.emit("character-store", this.items)
    }

    /** An offer whose unit id is already owned (board or bench) was consumed by an earlier purchase. */
    isConsumed(item: StoreItem) {
        const id = item.character.id
        return Boolean(this.team.getById(id) || this.team.bench.getCharacter(id))
    }

    plan(id: string, destination: PurchaseDestination) {
        const item = this.items.find((o) => o.character.id === id)
        if (!item || item.sold || !isPreparing(this.scene) || this.isConsumed(item) || this.scene.playerGold < item.cost) return
        const { name, level } = item.character
        const { bench } = this.team
        let result = level
        let onBoard = false
        while (true) {
            const match = bench.wouldLevelUp(name, result, id)
            if (!match.wouldLevelUp) break
            if (match.matchingCharsInBoard.length) {
                onBoard = true
                break
            }
            result++
        }
        const merge = onBoard || result !== level
        if (destination?.kind === "bench") return !merge && bench.isFull() ? undefined : { item, merge, point: undefined }
        if (destination?.kind !== "board" || !destination.cell) return
        const { cell } = destination,
            geometry = this.scene.grid.geometry(),
            units = this.team.getChildren()
        if (
            !Number.isInteger(cell.col) ||
            !Number.isInteger(cell.row) ||
            !isAllowedCell(geometry, cell) ||
            units.some((u) => sameCell(cell, confirmedCell(geometry, u.boardX, u.boardY)))
        )
            return
        if (!onBoard && units.length + 1 > this.team.maxBoardWith({ adding: { level: result } })) return
        return { item, merge, point: cellToCenter(geometry, cell) }
    }

    buy(id: string, destination: PurchaseDestination): boolean {
        const item = this.items.find((o) => o.character.id === id)
        if (!item || item.sold || !isPreparing(this.scene)) return false
        // A reload before the store was persisted could show an offer already bought: mark it
        // sold without charging instead of creating a second unit with the same id.
        if (this.isConsumed(item)) {
            item.sold = true
            this.save()
            EventBus.emit("character-store", this.items)
            return false
        }

        const plan = this.plan(id, destination)
        if (!plan) return false
        const bench = this.team.bench
        return runBatch(this.scene, () => {
            if (!bench.receivePurchase(item.character, plan.point)) return false
            item.sold = true
            this.scene.changePlayerGold(this.scene.playerGold - item.cost)
            bench.save()
            this.save()
            EventBus.emit("character-store", this.items)
            return true
        })
    }

    getCost(level: number) {
        return Math.max(BASE_COST, Math.pow(3, level - 1))
    }

    sellFromId(id: string) {
        const character = this.team.getById(id)
        if (character) {
            this.sell(character)
        }
    }

    /** Sells a board unit (only during preparation); the sale is saved once. Returns whether it sold. */
    sell(character: Character): boolean {
        // Only units really on the board can be sold here (bench units use `Bench.sell`).
        if (!isPreparing(this.scene) || !this.team.contains(character) || character.merging || this.team.canRemove?.(character) === false)
            return false

        runBatch(this.scene, () => {
            const refund = this.getCost(character.level)
            this.scene.changePlayerGold(this.scene.playerGold + refund)

            // Return the equipped items to the backpack before the character is gone.
            for (const item of Array.from(character.items)) {
                if (item.temporarySource) continue
                character.unequipItem(item)
            }

            character.destroy(true)
            this.team.reset()
            this.team.bench.remove(character.id)
            this.scene.savePlayerCharacters(this.team.getChildren().map((char) => char.getDto()))
            this.scene.saveProgress()
        })
        return true
    }

    getMatchingCharacter(item: StoreItem) {
        const matchingCharsInStore: StoreItem[] = []

        for (const potentialItem of this.items) {
            if (potentialItem.sold || potentialItem === item) {
                continue
            }

            if (potentialItem.character.name === item.character.name && potentialItem.character.level === item.character.level) {
                matchingCharsInStore.push(potentialItem)
            }
        }

        return matchingCharsInStore
    }
}
