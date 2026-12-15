import { Game } from "../../scenes/Game"
import { EventBus } from "../../tools/EventBus"
import { RNG } from "../../tools/RNG"
import { writeRunStorage } from "../../tools/RunStorage"
import { CharacterRegistry } from "../CharacterRegistry"
import { sanitizeBenchDtos, toBenchDto } from "./BenchDto"
import { Character, CharacterDto } from "./Character"
import { PlayerTeam } from "./PlayerTeam"

export class Bench {
    team: PlayerTeam
    characters: CharacterDto[] = []
    scene: Game

    constructor(team: PlayerTeam) {
        this.team = team
        this.scene = team.scene
        this.load()
    }

    isFull() {
        return this.characters.length >= this.scene.max_bench_size
    }

    getCharacter(id: string) {
        return this.characters.find((character) => character.id === id)
    }

    emit() {
        EventBus.emit("character-bench", this.characters)
    }

    save() {
        try {
            writeRunStorage("bench", JSON.stringify(this.characters))
            this.emit()
        } catch (error) {
            console.error("Error saving bench:", error)
        }
    }

    clear() {
        this.characters = []
        this.save()
    }

    load() {
        try {
            const data = localStorage.getItem("bench")
            if (data) {
                // Old saves kept the item list of stored units, although those items had
                // already been returned to the backpack: strip them instead of recreating copies.
                const { characters, changed } = sanitizeBenchDtos(JSON.parse(data))
                this.characters = characters
                if (this.characters.length > this.scene.max_bench_size) {
                    this.characters.pop()
                }
                if (changed) this.save()
            }
        } catch (error) {
            console.error("Error loading saved bench:", error)
        }
    }

    /** Drops bench entries whose unit already stands on the board (same id): never keep two copies. */
    reconcileWithBoard(boardIds: Iterable<string>) {
        const { characters, changed } = sanitizeBenchDtos(this.characters, boardIds)
        if (!changed) return
        this.characters = characters
        this.save()
    }

    add(dto: CharacterDto) {
        const name = dto.name
        const level = dto.level

        const { matchingCharsInBench, matchingCharsInBoard, wouldLevelUp } = this.wouldLevelUp(name, level, dto.id)

        this.characters.push(toBenchDto(dto))
        this.save()

        if (wouldLevelUp) {
            const shouldSummon = matchingCharsInBoard.length > 0

            if (shouldSummon) {
                // Board units can't change mid-fight: the copies wait in the bench and merge
                // once one of them is summoned while idle.
                if (this.scene.state !== "idle") return

                matchingCharsInBench.forEach((item) => this.summon(item.id, true))
                this.summon(dto.id, true)
            } else {
                const donors = [...matchingCharsInBench, dto]
                donors.forEach((donor) => this.remove(donor.id))
                const character = CharacterRegistry.create(name, this.scene, dto.id)
                character.id = RNG.uuid()
                character.levelUpTo(dto.level)
                character.levelUp()
                this.add(character.getDto())
                character.destroy(true)
                this.save()
            }
        }
    }

    remove(id: string) {
        this.characters = [...this.characters.filter((item) => item.id !== id)]
        this.save()
    }

    /**
     * Moves a stored unit to the board as a transaction: validates state, identity and
     * capacity, builds the unit, confirms its cell, and only then removes it from the bench.
     * Any failure destroys the partial unit and keeps the bench entry untouched.
     */
    summon(id: string, force = false): boolean {
        if (this.scene.state !== "idle") return false

        const dto = this.getCharacter(id)
        if (!dto) return false
        if (this.team.getById(dto.id)) return false
        if (!force && this.team.countActive() >= this.scene.max_characters_in_board) return false

        let character: Character | undefined
        try {
            character = CharacterRegistry.load(toBenchDto(dto), this.scene)
            this.team.add(character)
        } catch (error) {
            console.error("Error summoning character:", error)
            if (character) this.team.discardCharacter(character)
            return false
        }

        this.remove(id)
        EventBus.emit("select-char", character)
        return true
    }

    sell(id: string) {
        const dto = this.getCharacter(id)
        if (dto) {
            const refund = this.team.store.getCost(dto.level)
            this.scene.changePlayerGold(this.scene.playerGold + refund)
            this.remove(id)
        }
    }

    getMatchingCharacter(name: string, level: number, id: string) {
        const matchingCharsInBench: CharacterDto[] = []

        for (const dto of this.characters) {
            if (dto.id === id) {
                continue
            }

            if (dto.name === name && dto.level === level) {
                matchingCharsInBench.push(dto)
            }
        }
        return matchingCharsInBench
    }

    wouldLevelUp(name: string, level: number, id: string) {
        const matchingCharsInBoard = this.team.getMatchingCharacters(name, level)
        const matchingCharsInBench = this.getMatchingCharacter(name, level, id)

        return { matchingCharsInBench, matchingCharsInBoard, wouldLevelUp: matchingCharsInBench.length + matchingCharsInBoard.length >= 2 }
    }

    getHighestLevelChar() {
        return this.characters.reduce((level, char) => (level > char.level ? level : char.level), 0)
    }

}
