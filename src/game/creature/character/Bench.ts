import { Game } from "../../scenes/Game"
import { EventBus } from "../../tools/EventBus"
import { RNG } from "../../tools/RNG"
import { readRunKey, repairRunWrite, requestRunWrite, runBatch } from "../../systems/Run/RunPersistence"
import { isPreparing } from "../../systems/Run/Preparation"
import {selectGuard} from "../classes/serginho/RoyalGuard"
import {capacity} from "../classes/serginho/ShadowRules"
import { CharacterRegistry } from "../CharacterRegistry"
import { sanitizeBenchDtos, toBenchDto } from "./BenchDto"
import { Character, CharacterDto } from "./Character"
import { PlayerTeam } from "./PlayerTeam"
import { completesCharacterMerge } from "./StoreOfferPolicy"

export class Bench {
    team: PlayerTeam
    characters: CharacterDto[] = []
    private stagingPurchase?: { keeper?: Character; donor?: Character }
    scene: Game

    constructor(team: PlayerTeam) {
        this.team = team
        this.scene = team.scene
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

    /** Persists the bench (written once per batch, with the bench as it is at that moment). */
    save() {
        if (this.stagingPurchase) return
        requestRunWrite(this.scene, "bench", () => JSON.stringify(this.characters))
        this.emit()
    }

    clear() {
        this.characters = []
        this.save()
    }

    /**
     * Restores the saved bench (called by the scene while it loads the run). A bench that needed
     * fixing is written back as a repair; an unreadable one is left as it is in storage.
     */
    load(isKnownName?: (name: string) => boolean) {
        const saved = readRunKey(this.scene, "bench")
        if (saved.status !== "ok") return

        // Old saves kept the item list of stored units, although those items had
        // already been returned to the backpack: strip them instead of recreating copies.
        const { characters, changed } = sanitizeBenchDtos(saved.value, [], isKnownName)
        this.characters = characters
        // Recovery may temporarily exceed the purchase limit. Never delete owned units.
        if (changed) repairRunWrite(this.scene, "bench", () => JSON.stringify(this.characters))
        this.emit()
    }

    /** Drops bench entries whose unit already stands on the board (same id): never keep two copies. */
    reconcileWithBoard(boardIds: Iterable<string>) {
        const { characters, changed } = sanitizeBenchDtos(this.characters, boardIds)
        if (!changed) return
        this.characters = characters
        this.save()
    }

    /** Isolate intermediate DTOs (including chain merges) from observers and the save journal. */
    receivePurchase(dto: CharacterDto, point?: { x: number; y: number }) {
        if (this.stagingPurchase) return false
        const previous = this.characters
        this.stagingPurchase = {}
        this.characters = previous.slice()
        let accepted = false
        try {
            const result = this.add(dto)
            accepted = result !== false && (!point || result === null || this.summon(result.id, point))
            if (!accepted || result === false) return false
            const keeper = this.stagingPurchase.keeper
            const unit = keeper ?? (point && result ? this.team.getById(result.id) : undefined)
            return { unit, keeper, donor: this.stagingPurchase.donor, id: keeper?.id ?? result?.id }
        } catch (error) {
            console.error("Could not prepare purchase", error)
            return false
        } finally {
            this.stagingPurchase = undefined
            if (!accepted) this.characters = previous
        }
    }

    /** Final stored identity, null for a field merge, false for a failed donor entry. */
    add(dto: CharacterDto): CharacterDto | null | false {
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
                if (this.scene.state !== "idle") return dto

                if (this.stagingPurchase) this.stagingPurchase.keeper = matchingCharsInBoard[0]
                return this.summonForMerge([dto, ...matchingCharsInBench].slice(0, Math.max(1, 3 - matchingCharsInBoard.length))) ? null : false
            } else {
                const donors = [...matchingCharsInBench.slice(0, 2), dto]
                donors.forEach((donor) => this.remove(donor.id))
                // The merged unit only exists as data until it is summoned.
                const next:CharacterDto=CharacterRegistry.definition(name).offerDto(RNG.uuid(), dto.level + 1)
                if(name==='serginho'){
                    const sheet=CharacterRegistry.definition(name).sheet(next.level)
                    next.guard=selectGuard(donors.flatMap(d=>d.guard??[]),[],capacity(sheet.abilityPower,sheet.baseAbilityPower))
                }
                return this.add(next)
            }
        }
        return dto
    }

    remove(id: string) {
        this.characters = [...this.characters.filter((item) => item.id !== id)]
        this.save()
    }

    private mergeDonors = new Set<string>()
    isMergeDonor(id: string) {
        return this.mergeDonors.has(id)
    }

    /** Only a complete triplet may borrow space while its animation is running. */
    private summonForMerge(donors: CharacterDto[]) {
        const previous = [...this.characters]
        const prepared: Character[] = []
        this.mergeDonors = new Set(donors.map((d) => d.id))
        try {
            if (!isPreparing(this.scene) || donors.some((d) => this.team.getById(d.id))) return false
            for (const donor of donors) prepared.push(CharacterRegistry.load(toBenchDto(donor), this.scene))
            for (const unit of prepared) this.team.add(unit)
            // The incoming DTO is first, including when a reserve triplet produced a new ID.
            if (this.stagingPurchase) this.stagingPurchase.donor = prepared[0]
            this.characters = previous.filter((d) => !this.mergeDonors.has(d.id))
            this.save()
            return true
        } catch (error) {
            for (const unit of prepared) this.team.discardCharacter(unit)
            this.characters = previous
            this.save()
            console.error("Could not place donors", error)
            return false
        } finally {
            this.mergeDonors.clear()
        }
    }

    /** Confirm placement before removing the bench entry. */
    summon(id: string, point?: { x: number; y: number }): boolean {
        if (!isPreparing(this.scene)) return false

        const dto = this.getCharacter(id)
        if (!dto) return false
        if (this.team.getById(dto.id)) return false
        if (!this.isMergeDonor(id) && this.team.countActive() >= (this.team.maxBoardWith?.({ adding: dto }) ?? this.scene.max_characters_in_board))
            return false

        let character: Character | undefined
        try {
            character = CharacterRegistry.load(toBenchDto(dto), this.scene)
            if (point) {
                character.boardX = point.x
                character.boardY = point.y
            }
            if (point) this.team.add(character, undefined, true)
            else this.team.add(character)
        } catch (error) {
            console.error("Error summoning character:", error)
            if (character) this.team.discardCharacter(character)
            return false
        }

        this.remove(id)
        return true
    }

    /** Sells a stored unit; like the whole store, refused during combat. Returns whether it sold. */
    sell(id: string): boolean {
        if (!isPreparing(this.scene)) return false

        const dto = this.getCharacter(id)
        if (!dto) return false

        runBatch(this.scene, () => {
            const refund = this.team.store.getCost(dto.level)
            this.scene.changePlayerGold(this.scene.playerGold + refund)
            this.remove(id)
        })
        this.scene.audioDirector?.commerce?.report("sell")
        return true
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

        return { matchingCharsInBench, matchingCharsInBoard, wouldLevelUp: completesCharacterMerge(matchingCharsInBoard.length, matchingCharsInBench.length) }
    }

    getHighestLevelChar() {
        return this.characters.reduce((level, char) => (level > char.level ? level : char.level), 0)
    }
}
