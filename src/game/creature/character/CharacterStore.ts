import { Game } from "../../scenes/Game"
import { EventBus } from "../../tools/EventBus"
import { RNG } from "../../tools/RNG"
import { readRunKey, repairRunWrite, requestRunWrite, runBatch } from "../../systems/Run/RunPersistence"
import { RunCatalog, sanitizeStoreItems } from "../../systems/Run/RunSaveSchema"
import { isPreparing } from "../../systems/Run/Preparation"
import { CharacterRegistry } from "../CharacterRegistry"
import { TraitsRegistry } from "../../systems/Traits/TraitsRegistry"
import { Character, CharacterDto } from "./Character"
import { PlayerTeam } from "./PlayerTeam"
import {
    PAID_REROLL_COST,
    STORE_INFLUENCED_OFFER_COUNT,
    STORE_OFFER_COUNT,
    STORE_UNIFORM_OFFER_COUNT,
} from "./StoreReroll"
import {
    chooseInfluencedOfferNames,
    hasStoreAffinityContext,
    nextStorePrdMisses,
    StoreOfferAffinity,
    type StoreOfferContext,
    type StoreTraitDefinition,
} from "./StoreOfferPolicy"
import { cellToCenter, confirmedCell, isAllowedCell, sameCell } from "./BoardPlacement"
import { automaticDestination, purchasePlacement, type PurchaseDestination } from "./PurchasePlacement"
import { formationFor } from "./BeastPlacement"

export type { PurchaseDestination } from "./PurchasePlacement"

const MAX_ITEMS_IN_STORE = STORE_OFFER_COUNT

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
        if (!free && !isPreparing(this.scene)) return false
        if (!free && this.scene.playerGold < PAID_REROLL_COST) {
            this.scene.audioDirector?.commerce?.report("refused")
            return false
        }

        runBatch(this.scene, () => this.rollOffers(free))
        if (!free) this.scene.audioDirector?.commerce?.report("refreshOffers")
        return true
    }

    private offerContext(): StoreOfferContext {
        const board = (this.team.getChildren?.() ?? [])
            .map((unit) => ({
                name: unit.name,
                level: unit.level,
                merging: unit.merging,
                grantedTraits: Array.from(unit.items ?? [])
                    .map((item) => item.grantedTrait)
                    .filter((trait): trait is string => Boolean(trait)),
            }))
        const bench = (this.team.bench?.characters ?? [])
            .filter((dto) => !this.team.bench.isMergeDonor?.(dto.id))
            .map((dto) => ({ name: dto.name, level: dto.level }))
        const traits: StoreTraitDefinition[] = (TraitsRegistry.entries?.() ?? []).map(({ name, entry }) => {
            const trait = new entry.ctor(entry.comp)
            return { name, comp: entry.comp, stages: Array.from(trait.stages.keys()) }
        })
        return { board, bench, traits }
    }

    private pushOffer(definition: { offerDto: (id: string, level: number) => CharacterDto }, level: number) {
        const id = RNG.uuid()
        const dto = definition.offerDto(id, level)
        this.items.push({ character: dto, cost: this.getCost(dto.level), sold: false })
        return dto
    }

    private fillUniformOffers(highestPossibleLevel: number) {
        // Offers come from lightweight definitions: no combatant is built to price or describe them.
        for (let index = 1; index <= MAX_ITEMS_IN_STORE; index++) {
            const definition = CharacterRegistry.randomDefinition()
            const id = RNG.uuid()
            const targetLevel = RNG.characterLevel(highestPossibleLevel)
            const dto = definition.offerDto(id, targetLevel)
            this.items.push({ character: dto, cost: this.getCost(dto.level), sold: false })
        }
    }

    /** First store of a new run: uniform offers without consuming PRD protection or advancing it. */
    shuffleInitial(): boolean {
        runBatch(this.scene, () => {
            this.items = []
            const highestPossibleLevel = Math.max(1, this.team.getHighestLevelChar(), this.team.bench.getHighestLevelChar())
            this.fillUniformOffers(highestPossibleLevel)
            if (!this.scene.isHydratingSavedRun) EventBus.emit("character-store", this.items)
            this.save()
        })
        return true
    }

    private rollOffers(free: boolean) {
        this.items = []
        const highestPossibleLevel = Math.max(1, this.team.getHighestLevelChar(), this.team.bench.getHighestLevelChar())
        const context = this.offerContext()

        if (!hasStoreAffinityContext(context)) {
            // Empty board and tavern: every candidate has the same weight and no PRD direction applies.
            this.fillUniformOffers(highestPossibleLevel)
        } else {
            for (let index = 1; index <= STORE_UNIFORM_OFFER_COUNT; index++) {
                const definition = CharacterRegistry.randomDefinition()
                const id = RNG.uuid()
                const targetLevel = RNG.characterLevel(highestPossibleLevel)
                const dto = definition.offerDto(id, targetLevel)
                this.items.push({ character: dto, cost: this.getCost(dto.level), sold: false })
            }
            // The remaining influenced slots are generated below.

            const affinity = new StoreOfferAffinity(context)
            const allNames = CharacterRegistry.getAllRegistered?.() ?? []
            const influencedLevels = Array.from({ length: STORE_INFLUENCED_OFFER_COUNT }, () =>
                RNG.characterLevel(highestPossibleLevel),
            )
            const relevantSlots = allNames.length > 0
                ? influencedLevels.map((level) => affinity.relevant(allNames, level))
                : influencedLevels.map(() => [])
            const misses = this.scene.runProgression?.storePrdMisses ?? 0

            const allCandidates = allNames.length > 0 ? affinity.weights(allNames) : []
            const influencedNames = allNames.length > 0
                ? chooseInfluencedOfferNames(allCandidates, relevantSlots, misses, () => RNG.fraction())
                : influencedLevels.map(() => undefined)
            for (let index = 0; index < STORE_INFLUENCED_OFFER_COUNT; index++) {
                const level = influencedLevels[index]
                const name = influencedNames[index]
                const definition = name === undefined ? CharacterRegistry.randomDefinition() : CharacterRegistry.definition(name)
                this.pushOffer(definition, level)
            }

            const hasRelevant = this.items.some((item) =>
                affinity.isRelevant(item.character.name, item.character.level),
            )
            const next = nextStorePrdMisses(misses, hasRelevant)
            if (this.scene.runProgression) this.scene.runProgression.storePrdMisses = next
            this.scene.saveProgress?.()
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
            // The bench may already be loaded while the board is still missing.
            this.fillUniformOffers(Math.max(1, this.team.getHighestLevelChar(), this.team.bench.getHighestLevelChar()))
            repaired = true
        }
        if (!this.scene.isHydratingSavedRun) EventBus.emit("character-store", this.items)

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
        if (destination?.kind !== "board" && destination?.kind !== "bench") return
        const merge = bench.wouldLevelUp(name, level, id).wouldLevelUp
        const cell = destination.kind === "board" ? destination.cell : undefined
        const geometry = cell && this.scene.grid.geometry()
        if(cell && geometry && name==="silvano" && !formationFor(geometry,this.team.getChildren(true),cell)){
            if(merge&&isAllowedCell(geometry,cell)&&!this.team.getChildren(true).some(u=>sameCell(cell,confirmedCell(geometry,u.boardX,u.boardY))))
                return this.planForMerge(item)
            return
        }
        const effective = purchasePlacement(destination, {
            freeAlliedCell: !!cell && !!geometry && Number.isInteger(cell.col) && Number.isInteger(cell.row) &&
                isAllowedCell(geometry, cell) && !this.team.getChildren(true).some((u) => sameCell(cell, confirmedCell(geometry, u.boardX, u.boardY))),
            boardFull: destination.kind === "board" && this.team.isBoardFull(),
            benchFull: bench.isFull(),
            merge,
        })
        if (!effective) return
        const point = effective.kind === "board" && geometry ? cellToCenter(geometry, effective.cell) : undefined
        return { item, merge, destination: effective, point }
    }

    currentOffer(id: string, index: number) {
        const item = this.items[index]
        return item && !item.sold && item.character.id === id ? item : undefined
    }

    private planForMerge(item:StoreItem){
        return {item,merge:true,destination:{kind:"bench"} as const,point:undefined}
    }

    buyAutomatic(id: string, index: number) {
        if (!this.currentOffer(id, index)) return { reason: 'stale' } as const
        const destination = automaticDestination(this.scene.grid.geometry(), this.team.getChildren(true))
        if(destination.kind==="board" && this.items[index].character.name==="silvano" && !this.plan(id,destination))
            return this.purchase(id,{kind:"bench"},true)||{reason:"refused"} as const
        return this.purchase(id, destination, true) || { reason: 'refused' } as const
    }

    buy(id: string, destination: PurchaseDestination): boolean {
        return !!this.purchase(id, destination)
    }

    private purchase(id: string, destination: PurchaseDestination, automatic = false) {
        const receipt = this.deliver(id, destination)
        const audio = this.scene.audioDirector
        if (audio && !this.scene.isHydratingSavedRun && isPreparing(this.scene)) {
            if (!receipt) audio.commerce?.report("refused")
            else {
                const unit = receipt.unit
                // Click purchases fly to their final slot. The animation owns only the contact.
                if (automatic && !receipt.donor) audio.commerce?.report("buy")
                else {
                    audio.commerce?.report(unit ? "buyBoard" : "buyBench", unit && { x: unit.boardX, y: unit.boardY })
                    if (receipt.merge && !receipt.keeper) audio.play("fusion")
                }
            }
        }
        return receipt
    }

    private deliver(id: string, destination: PurchaseDestination) {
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
            const delivery = bench.receivePurchase(item.character, plan.point)
            if (!delivery) return false
            item.sold = true
            this.scene.changePlayerGold(this.scene.playerGold - item.cost)
            bench.save()
            this.save()
            EventBus.emit("character-store", this.items)
            return { ...delivery, merge: plan.merge }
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
        this.scene.audioDirector?.commerce?.report("sell")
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
