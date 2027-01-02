import { CharacterRegistry } from "../CharacterRegistry"
import { Game } from "../../scenes/Game"
import { Augment } from "../../systems/Augment/Augment"
import { Trait } from "../../systems/Traits/Trait"
import { TraitsRegistry } from "../../systems/Traits/TraitsRegistry"
import { grantedTraits } from "../../systems/Traits/TraitMembership"
import { DamageChart } from "../../tools/DamageChart"
import { EventBus } from "../../tools/EventBus"
import { CreatureGroup } from "../CreatureGroup"
import { Bench } from "./Bench"
import { toBenchDto } from "./BenchDto"
import { BoardCell, BoardPoint, cellKey, cellToCenter, confirmedCell, DropPlan, findOpenCell, normalizePlacements, occupiedCells } from "./BoardPlacement"
import { calculateMaxCharactersInBoard } from "./boardLimit"
import { Character } from "./Character"
import { CharacterStore } from "./CharacterStore"
import { calculateDefeatConsolationGold, calculateFloorVictoryExtraLives, calculateFloorVictoryReward } from "./floorReward"
import { relocateBoardUnit } from "../../tools/boardRelocation"
import { runBatch } from "../../systems/Run/RunPersistence"
import { isPreparing } from "../../systems/Run/Preparation"
import {formationFor} from "./BeastPlacement"

export class PlayerTeam extends CreatureGroup {
    damageChart: DamageChart
    store: CharacterStore
    bench: Bench
    activeTraits: Trait[] = []
    // Bench.isMergeDonor only lasts through the synchronous purchase. The tween can outlive it.
    private readonly temporaryDonors = new WeakSet<Character>()

    constructor(
        scene: Game,
        minions?: boolean,
        children?: Character[] | Phaser.Types.GameObjects.Group.GroupConfig | Phaser.Types.GameObjects.Group.GroupCreateConfig,
        config?: Phaser.Types.GameObjects.Group.GroupConfig | Phaser.Types.GameObjects.Group.GroupCreateConfig,
    ) {
        super(scene, minions, children, config)
        this.damageChart = new DamageChart(this)
        this.bench = new Bench(this)
        this.store = new CharacterStore(this)
    }

    override getChildren(minions = false, activeOnly = false) {
        return super.getChildren(minions, activeOnly) as Character[]
    }

    /** Join a live encounter without board placement, merging or persistence. */
    addCombatant(child: Character) {
        return super.add(child)
    }

    getById(id: string) {
        return this.getChildren().find((character) => character.id === id)
    }

    reset() {
        super.reset()
        this.normalizeBoardPlacements()
        this.resetTraits()
        for(const u of this.getChildren())u.army?.deploy()
        this.emitArray()
        // Units come back to life (active) and levels may have changed.
        this.boardChanged()
    }

    /**
     * Every way a unit leaves the board (sell, merge, bench, destroy) goes through `remove`,
     * which the group also calls when a child is destroyed.
     */
    override remove(child: Character, removeFromScene?: boolean, destroyChild?: boolean): this {
        child.bond?.clear()
        child.army?.clear()
        super.remove(child, removeFromScene, destroyChild)
        this.boardChanged()
        return this
    }

    override clear(removeFromScene?: boolean, destroyChild?: boolean): this {
        super.clear(removeFromScene, destroyChild)
        this.boardChanged()
        return this
    }

    /** The board counter depends on the units, their levels and their active state. */
    boardChanged() {
        this.scene?.invalidateCharacterCount?.()
    }

    /**
     * Adds a unit to the board. While a saved run is hydrating, saved coordinates are kept
     * as-is and `normalizeBoardPlacements` fixes them all at once afterwards. Otherwise the
     * unit keeps its confirmed cell only when it is allowed and free, else it takes the next
     * free cell; with no free cell the add throws so the caller can roll it back.
     */
    add(child: Character, addToScene?: boolean, exact = false): this {
        if (
            !this.scene.isHydratingSavedRun &&
            !this.bench.isMergeDonor?.(child.id) &&
            this.getChildren().length >= this.maxBoardWith({ adding: child })
        )
            throw new Error("Sem vaga no tabuleiro")
        super.add(child, addToScene)
        this.boardChanged()

        if (this.scene.isHydratingSavedRun) {
            child.reset()
            return this
        }

        if (this.bench.isMergeDonor?.(child.id)) {
            // Keep the bench DTO's unset coordinates: occupiedCells ignores them.
            this.temporaryDonors.add(child)
        }
        else if (!this.placeCharacter(child, exact)) {
            throw new Error(`No free board cell for ${child.name}`)
        }

        this.tryMerge(child)
        this.reset()
        this.saveAndEmit()

        return this
    }

    /** Confirms the unit on its own cell when allowed and free, otherwise on the next free cell. */
    placeCharacter(child: Character, exact = false): boolean {
        const grid = this.scene.grid
        if (!grid) return true

        const geometry = grid.geometry()
        const units = this.getChildren(true).filter(u=>!u.royalShadow)
        const occupied = occupiedCells(geometry, units, child)

        const current = confirmedCell(geometry, child.boardX, child.boardY)
        if (exact && (!current || occupied.has(cellKey(current)))) return false
        const cell = current && !occupied.has(cellKey(current)) ? current : findOpenCell(geometry, occupied)
        if (!cell) return false
        if(child.bond && !formationFor(geometry,units.filter(u=>u!==child&&u.master!==child),cell))return false

        this.placeAt(child, cellToCenter(geometry, cell))
        return true
    }

    /**
     * Single place where a unit's confirmed board position, sprite and body are updated together
     * (through `relocateBoardUnit`, which also syncs placement-based systems). Pass `refreshStats`
     * for an indirect move (a unit displaced by a swap) that nothing else refreshes afterwards.
     */
    placeAt(character: Character, { x, y }: BoardPoint, options: { refreshStats?: boolean } = {}) {
        relocateBoardUnit(character, x, y, { refreshStats: options.refreshStats ?? false })
    }

    getMatchingCharacters(name: string, level: number) {
        return this.getChildren(false, true).filter((character) => !character.merging && character.name === name && character.level === level)
    }

    tryMerge(pivot: Character) {
        if (this.scene.state === "fighting") return

        const name = pivot.name
        const level = pivot.level
        const matches = this.getMatchingCharacters(name, level)

        if (matches.length < 3) return

        // Keep the pivot; take any 2 others as donors
        const keep = matches.find((c) => c !== pivot) ?? pivot

        // Ensure the pivot is consumed if possible
        const rest = matches.filter((c) => c !== keep)
        const donors = [pivot, ...rest.filter((c) => c !== pivot)].slice(0, 2)

        // Basic merge animation, then destroy donors and level up the keeper
        this.mergeTriplet(keep, donors, () => {
            // After leveling up, try chaining (maybe we now have 3 of the next level)
            this.tryMerge(keep)
        })
    }

    /**
     * Animate donors moving into `keep`, then destroy donors and level up `keep`.
     * Very small, self-contained, and doesn’t reposition anyone else.
     *
     * The tweens are only the visual part: consuming the donors (their items back to the backpack,
     * the donors destroyed) and leveling the keeper happen together at the end, as one transition
     * saved once. Until then the save keeps the three copies, so a reload never sees a half merge.
     */
    private mergeTriplet(keep: Character, donors: Character[], onComplete?: () => void) {
        const scene = this.scene as Game

        // Disable interactions during merge
        const disable = (c: Character) => {
            c.disableInteractive()
            scene.input.setDraggable(c, false)
        }
        const enable = (c: Character) => {
            c.setInteractive({ useHandCursor: true })
            scene.input.setDraggable(c, true)
        }

        disable(keep)
        donors.forEach(disable)
        // Units in flight can't be matched, benched or sold again until the merge settles.
        keep.merging = true
        donors.forEach((donor) => (donor.merging = true))

        // Simple tween helper
        const tweenToKeep = (donor: Character, delay: number) => {
            scene.tweens.add({
                targets: donor,
                x: keep.x,
                y: keep.y,
                scale: { from: donor.scale, to: donor.scale * 0.85 },
                alpha: { from: 1, to: 0 },
                duration: 350,
                delay,
                ease: "Sine.easeInOut",
                // the donor stays (faded, merging) until the whole merge is applied
                onComplete: () => doneOne(),
            })
        }

        let remaining = donors.length
        const doneOne = () => {
            remaining -= 1
            if (remaining === 0) {
                // Pop effect on the keeper, then level up
                scene.tweens.add({
                    targets: keep,
                    scale: { from: keep.scale, to: keep.scale * 1.08 },
                    duration: 160,
                    yoyo: true,
                    ease: "Sine.easeOut",
                    onComplete: () => {
                        runBatch(scene, () => {
                            const guards=donors.flatMap(u=>u.army?.remember()??[])
                            for (const donor of donors) {
                                for (const item of Array.from(donor.items)) {
                                    donor.unequipItem(item)
                                }
                                donor.destroy(true)
                            }
                            keep.merging = false
                            keep.levelUp()
                            if (!scene.isHydratingSavedRun) {
                                scene.audioDirector?.play("fusion", { x: keep.boardX, y: keep.boardY })
                                scene.audioDirector?.level()
                            }
                            enable(keep)
                            this.resetTraits()
                            this.refreshAllStats()
                            if(keep.army){
                                keep.army.clear()
                                keep.army.candidates=guards
                                keep.army.select()
                                keep.army.deploy()
                            }
                            this.saveAndEmit()
                            onComplete?.()
                        })
                    },
                })
            }
        }

        // Start donors’ animations (slightly staggered)
        donors.forEach((donor, index) => tweenToKeep(donor, index * 80))
    }

    grantFloorReward(floor: number, fastVictory = false) {
        const reward = calculateFloorVictoryReward(floor, fastVictory)
        this.scene.addPlayerGold(reward.totalGold, "victory")
        const extraLives = calculateFloorVictoryExtraLives(floor)
        if (extraLives > 0) {
            this.scene.changePlayerLives(this.scene.playerLives + extraLives)
        }
        this.store.shuffle()
        this.scene.audioDirector?.play("refreshOffers")
    }

    grantDefeatConsolation(floor: number) {
        const gold = calculateDefeatConsolationGold(floor)
        this.scene.addPlayerGold(gold, "defeat")
        this.store.shuffle()
        this.scene.audioDirector?.play("refreshOffers")
    }

    getHighestLevelChar() {
        return this.getChildren().reduce((level, char) => (level > char.level ? level : char.level), 0)
    }

    getMaxBoardCharacters() {
        return calculateMaxCharactersInBoard(this.getHighestLevelChar(), this.scene.arena?.definition.capacity)
    }

    saveCurrentCharacters() {
        if (this.scene.isHydratingSavedRun) return

        const characters = this.getChildren()
        this.scene.savePlayerCharacters(characters.map((char) => char.getDto()))
    }

    /**
     * Puts every unit on an allowed, unique cell: units outside the grid, on a forbidden row
     * or sharing a cell move to a free one, and off-center units snap to their cell center.
     * Returns whether any confirmed position changed (used to persist repaired saves).
     */
    normalizeBoardPlacements(): boolean {
        const grid = this.scene.grid
        if (!grid) return false

        const characters = this.getChildren().filter((u) => !this.temporaryDonors.has(u))
        const placements = normalizePlacements(characters, grid.geometry())
        let changed = false

        placements.forEach((placement, index) => {
            const character = characters[index]
            if (!placement.position) {
                console.warn(`No free board cell left for ${character.name}`)
                return
            }

            if (placement.moved) changed = true
            const offCenter = Math.abs(character.x - placement.position.x) > 1 || Math.abs(character.y - placement.position.y) > 1
            if (placement.moved || offCenter) this.placeAt(character, placement.position)
        })

        for(const u of characters){
            if(!u.bond)continue
            if(!u.bond.deploy()){
                this.remove(u)
                this.recoverToBench(u)
                changed=true
            }
        }
        return changed
    }

    /**
     * Rolls back a unit that failed to load or to join the board: destroys its sprite, body,
     * UI and the item sprites it created, and restores the team if it had already joined.
     */
    discardCharacter(character: Character) {
        const wasMember = this.contains(character)

        character.discard()

        if (wasMember) {
            this.reset()
            this.saveAndEmit()
        }
    }

    emitArray() {
        EventBus.emit("characters-change", this.getChildren())
    }

    saveAndEmit() {
        this.saveCurrentCharacters()
        this.emitArray()
    }

    /** Applies a chosen augment; refused during combat, because it resets the team. */
    override addAugment(augment: Augment): void {
        if (!isPreparing(this.scene)) return
        super.addAugment(augment)
        augment.onPick(this)
        this.refreshAllStats()
        EventBus.emit("augments-add", augment)
    }

    emitAugments() {
        EventBus.emit("augments-change", Array.from(this.augments.values()))
    }

    /**
     * The only way a board unit is stored in the bench (tavern, bench drawer and drops from
     * the bench onto an occupied cell). Permanent items go back to the backpack exactly once
     * and the stored DTO carries no items, so summoning it again never recreates copies.
     */
    benchCharacter(character: Character): boolean {
        if (!this.canBench(character)) return false
        runBatch(this.scene, () => this.storeInBench(character))
        this.scene.audioDirector?.commerce?.report("reserve")
        return true
    }

    canRemove(character: Character) {
        return this.getChildren().length - 1 <= this.maxBoardWith({ removing: character })
    }

    recoverToBench(character: Character) {
        const dto = toBenchDto(character.getDto())
        for (const item of Array.from(character.items)) if (!item.temporarySource) character.unequipItem(item)
        this.scene.runPersistence.repair("progress", (characters) =>
            JSON.stringify(this.scene.getProgress(characters ? JSON.parse(characters) : undefined)),
        )
        character.destroy(true)
        this.bench.characters = this.bench.characters.filter((c) => c.id !== dto.id)
        this.bench.characters.push(dto)
        this.scene.runPersistence.repair("bench", () => JSON.stringify(this.bench.characters))
        this.bench.emit()
    }

    canBench(character: Character): boolean {
        if (!isPreparing(this.scene)) return false
        if (!this.contains(character) || character.merging) return false
        return !this.bench.isFull() && this.canRemove(character)
    }

    /** Body of `benchCharacter`, also used for an occupant already detached by `enterFromBench`. */
    private storeInBench(character: Character) {
        for (const item of Array.from(character.items)) {
            if (item.temporarySource) continue
            character.unequipItem(item)
        }

        const dto = toBenchDto(character.getDto())
        character.destroy(true)
        this.resetTraits()
        this.saveAndEmit()
        // The returned items live in the backpack now: persist it explicitly, because a detached
        // occupant (swap from the bench) no longer persists progress when unequipping.
        this.scene.saveProgress()
        this.boardChanged()
        const stored = this.bench.add(dto)
        if (stored && stored.level > dto.level) this.scene.audioDirector?.play("fusion")
    }

    /**
     * Board limit of the composition that would result from adding and/or removing a unit.
     * The limit follows the highest level on the board, so replacing the top unit can lower it.
     */
    maxBoardWith({ adding, removing }: { adding?: Pick<Character, "level">; removing?: Character } = {}): number {
        const levels = this.getChildren()
            .filter((character) => character !== removing)
            .map((character) => character.level)
        if (adding) levels.push(adding.level)
        return calculateMaxCharactersInBoard(
            levels.reduce((highest, level) => Math.max(highest, level), 0),
            this.scene.arena?.definition.capacity,
        )
    }

    /**
     * Commits a unit built from a bench DTO onto `point`, swapping with `occupant` when given.
     * The swap is one operation: the occupant is only detached (items still equipped) until the
     * new unit has joined; if joining fails, the new unit is discarded, the occupant comes back
     * to its cell untouched and the bench is unchanged. Only after success does the new unit's
     * DTO leave the bench and the occupant go through the benching path.
     */
    enterFromBench(character: Character, point: BoardPoint, occupant?: Character): boolean {
        // the swap is saved once, with the final board, bench and backpack
        return runBatch(this.scene, () => this.enterFromBenchNow(character, point, occupant))
    }

    private enterFromBenchNow(character: Character, point: BoardPoint, occupant?: Character): boolean {
        if (
            !isPreparing(this.scene) ||
            (occupant && (!this.contains(occupant) || occupant.merging)) ||
            this.getChildren().length + (occupant ? 0 : 1) > this.maxBoardWith({ adding: character, removing: occupant })
        ) {
            this.discardCharacter(character)
            return false
        }

        if (occupant) this.remove(occupant)
        character.boardX = point.x
        character.boardY = point.y

        try {
            this.add(character, undefined, true)
        } catch (error) {
            console.error("Error placing bench character:", error)
            // Restore the original link directly (its cell and items never changed) instead of
            // repeating the add/merge/persist flow that just failed.
            if (occupant) {super.add(occupant);occupant.bond?.deploy()}
            this.rollbackEntry(character)
            return false
        }

        this.bench.remove(character.id)
        if (occupant) this.storeInBench(occupant)
        return true
    }

    /** Resolve the stored ID before constructing a unit, only for a valid board drop. */
    settleBenchGhost(
        id: string,
        drop: {
            cancelled: boolean
            overShopkeeper: () => boolean
            plan: () => { plan: DropPlan; occupant?: Character }
            cellCenter: (cell: BoardCell) => BoardPoint
        },
    ): "cancelled" | "sold" | "discarded" | "entered" {
        if (drop.cancelled) return "cancelled"
        const dto = this.bench.getCharacter(id)
        if (!dto || this.getById(id) || !isPreparing(this.scene)) return "discarded"
        if (drop.overShopkeeper()) return this.bench.sell(id) ? "sold" : "discarded"
        const { plan, occupant } = drop.plan()
        if (plan.kind === "reject" || (plan.kind === "benchOccupant" && (!occupant || occupant.merging))) return "discarded"
        let unit: Character
        try {
            unit = CharacterRegistry.load(toBenchDto(dto), this.scene)
        } catch {
            return "discarded"
        }
        const entered = this.enterFromBench(unit, drop.cellCenter(plan.cell), plan.kind === "benchOccupant" ? occupant : undefined)
        if (entered) this.scene.audioDirector?.commerce?.report("deploy", { x: unit.boardX, y: unit.boardY })
        return entered ? "entered" : "discarded"
    }

    /** Removes a failed entering unit and re-persists the restored board, never throwing. */
    private rollbackEntry(character: Character) {
        character.discard()
        try {
            this.resetTraits()
            this.saveAndEmit()
        } catch (error) {
            console.error("Error restoring board after a failed entry:", error)
        }
    }

    /** Cancels every board drag in progress (called when combat starts). */
    cancelDrags() {
        for (const character of this.getChildren(true)) character.cancelPendingDrag?.()
    }

    isBoardFull(): boolean {
        return this.countActive() >= this.getMaxBoardCharacters()
    }

    resetTraits() {
        const characters = this.getChildren()
        const uniqueCharacters = new Set<string>(characters.map((char) => char.name))

        // The previous instances stop acting before the new ones are built: a trait that
        // left the composition must not keep listeners or effects on its former units.
        for (const trait of this.activeTraits) {
            for (const character of this.getChildren(true)) {
                if (trait.wasMember(character)) trait.removeFrom(character)
            }
        }

        this.activeTraits = TraitsRegistry.compTraits(Array.from(uniqueCharacters), grantedTraits(characters))
        this.activeTraits.forEach((trait) => trait.startApplying(characters))

        this.refreshAllStats()
        EventBus.emit("active-traits", this.activeTraits)
        if(this.scene?.playerTeam===this && isPreparing(this.scene) && !this.scene.isHydratingSavedRun)
            this.scene.audioDirector?.traits?.prepare(this.activeTraits)
    }
}
