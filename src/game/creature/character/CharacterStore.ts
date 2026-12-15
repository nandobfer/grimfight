import { Game } from "../../scenes/Game"
import { EventBus } from "../../tools/EventBus"
import { RNG } from "../../tools/RNG"
import { writeRunStorage } from "../../tools/RunStorage"
import { CharacterRegistry } from "../CharacterRegistry"
import { Character, CharacterDto } from "./Character"
import { PlayerTeam } from "./PlayerTeam"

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
        this.load()

        if (this.items.length === 0) {
            this.shuffle()
        }
    }

    shuffle(free = true) {
        this.items = []
        const highestPossibleLevel = Math.max(1, this.team.getHighestLevelChar(), this.team.bench.getHighestLevelChar())

        for (let index = 1; index <= MAX_ITEMS_IN_STORE; index++) {
            const character = CharacterRegistry.random(this.scene)
            const targetLevel = RNG.characterLevel(highestPossibleLevel)
            character.levelUpTo(targetLevel)

            if (character.level === 1) {
                character.calculateStats()
            }
            const dto = character.getDto()
            this.items.push({ character: dto, cost: this.getCost(dto.level), sold: false })
            character.destroy(true)
        }

        if (!free) {
            this.scene.changePlayerGold(this.scene.playerGold - 2)
        }

        EventBus.emit("character-store", this.items)
        this.save()
    }

    save() {
        try {
            writeRunStorage("store", JSON.stringify(this.items))
        } catch (error) {
            console.error("Error saving store:", error)
        }
    }

    load() {
        try {
            const data = localStorage.getItem("store")
            if (data) {
                this.items = JSON.parse(data)
            }
        } catch (error) {
            console.error("Error loading saved store:", error)
        }
    }

    /** An offer whose unit id is already owned (board or bench) was consumed by an earlier purchase. */
    isConsumed(item: StoreItem) {
        const id = item.character.id
        return Boolean(this.team.getById(id) || this.team.bench.getCharacter(id))
    }

    buy(item: StoreItem) {
        if (item.sold) return

        // A reload before the store was persisted could show an offer already bought: mark it
        // sold without charging instead of creating a second unit with the same id.
        if (this.isConsumed(item)) {
            item.sold = true
            this.save()
            EventBus.emit("character-store", this.items)
            return
        }

        this.scene.changePlayerGold(this.scene.playerGold - item.cost)
        item.sold = true
        // Persist the purchase before anything else can fail or the page can reload.
        this.save()
        this.team.bench.add(item.character)

        // auto summon if empty slot on the board
        if (this.team.getChildren(false, true).length < this.scene.max_characters_in_board && this.scene.state === "idle") {
            this.team.bench.summon(item.character.id)
        }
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

    sell(character: Character) {
        // Only units really on the board can be sold here (bench units use `Bench.sell`).
        if (!this.team.contains(character) || character.merging) return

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
