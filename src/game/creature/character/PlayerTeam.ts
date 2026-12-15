import { Game } from "../../scenes/Game"
import { Augment } from "../../systems/Augment/Augment"
import { Trait } from "../../systems/Traits/Trait"
import { TraitsRegistry } from "../../systems/Traits/TraitsRegistry"
import { DamageChart } from "../../tools/DamageChart"
import { EventBus } from "../../tools/EventBus"
import { CreatureGroup } from "../CreatureGroup"
import { Bench } from "./Bench"
import { calculateMaxCharactersInBoard } from "./boardLimit"
import { Character } from "./Character"
import { CharacterStore } from "./CharacterStore"
import { calculateFloorVictoryReward } from "./floorReward"

export class PlayerTeam extends CreatureGroup {
    damageChart: DamageChart
    store: CharacterStore
    bench: Bench
    activeTraits: Trait[] = []

    constructor(
        scene: Game,
        minions?: boolean,
        children?: Character[] | Phaser.Types.GameObjects.Group.GroupConfig | Phaser.Types.GameObjects.Group.GroupCreateConfig,
        config?: Phaser.Types.GameObjects.Group.GroupConfig | Phaser.Types.GameObjects.Group.GroupCreateConfig
    ) {
        super(scene, minions, children, config)
        this.damageChart = new DamageChart(this)
        this.bench = new Bench(this)
        this.store = new CharacterStore(this)
    }

    override getChildren(minions = false, activeOnly = false) {
        return super.getChildren(minions, activeOnly) as Character[]
    }

    getById(id: string) {
        return this.getChildren().find((character) => character.id === id)
    }

    reset() {
        super.reset()
        this.deleteFuckedUpCharacter()
        this.resetTraits()
        this.emitArray()
    }

    add(child: Character, addToScene?: boolean): this {
        super.add(child, addToScene)

        if (child.boardX !== 0 && child.boardY !== 0) {
            child.reset()
            this.resetTraits()
            this.refreshAllStats()
            return this
        }

        const grid = this.scene.grid
        if (!grid) return this

        // bottom 3 rows for player
        const rows = [grid.rows - 1, grid.rows - 2, grid.rows - 3].filter((r) => r >= 0)

        const centeredCols = (n: number) => {
            const mid = Math.floor((n - 1) / 2)
            const out = [mid]
            for (let d = 1; out.length < n; d++) {
                if (mid + d < n) out.push(mid + d)
                if (mid - d >= 0) out.push(mid - d)
            }
            return out
        }
        const colOrder = centeredCols(grid.cols)

        outer: for (const row of rows) {
            for (const col of colOrder) {
                const { x, y } = grid.cellToCenter(col, row)
                // consider the cell taken if any character is at that cell center
                const taken = this.getChildren().some((c) => c !== child && c.boardX === x && c.boardY === y)
                if (!taken) {
                    child.boardX = x
                    child.boardY = y
                    child.setPosition(x, y)
                    child.body?.reset(x, y)
                    child.reset()
                    child.onPlacementChange()
                    break outer
                }
            }
        }

        this.tryMerge(child)
        this.reset()
        this.saveAndEmit()

        return this
    }

    getMatchingCharacters(name: string, level: number) {
        return this.getChildren(false, true).filter((character) => character.name === name && character.level === level)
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
                onComplete: () => {
                    // destroy donor after reaching the keeper
                    for (const item of donor.items) {
                        donor.unequipItem(item)
                    }
                    donor.destroy(true)
                    doneOne()
                },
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
                        keep.levelUp()
                        enable(keep)
                        this.resetTraits()
                        this.refreshAllStats()
                        this.saveAndEmit()
                        onComplete?.()
                    },
                })
            }
        }

        // Start donors’ animations (slightly staggered)
        donors.forEach((donor, index) => tweenToKeep(donor, index * 80))
    }

    grantFloorReward(floor: number, fastVictory = false) {
        const reward = calculateFloorVictoryReward(floor, fastVictory)
        this.scene.addPlayerGold(reward.totalGold)
        if (floor % 10 === 0) {
            this.scene.changePlayerLives(this.scene.playerLives + 3)
        }
        this.store.shuffle()
    }

    grantDefeatConsolation(floor: number) {
        const gold = Math.round(floor * 0.3)
        this.scene.addPlayerGold(gold)
        this.store.shuffle()
    }

    getHighestLevelChar() {
        return this.getChildren().reduce((level, char) => (level > char.level ? level : char.level), 0)
    }

    getMaxBoardCharacters() {
        return calculateMaxCharactersInBoard(this.getHighestLevelChar())
    }

    saveCurrentCharacters() {
        if (this.scene.isHydratingSavedRun) return

        const characters = this.getChildren()
        this.scene.savePlayerCharacters(characters.map((char) => char.getDto()))
    }

    deleteFuckedUpCharacter() {
        const grid = this.scene.grid
        if (!grid) return

        for (const character of this.getChildren()) {
            if (!(character.boardX > 0 && character.boardY > 0)) {
                this.placeInOpenCell(character)
                continue
            }

            const cell = grid.worldToCell(character.boardX, character.boardY)
            if (!cell) {
                this.placeInOpenCell(character)
                continue
            }

            // snap slightly off-center characters to exact center (no reflow)
            const center = grid.cellToCenter(cell.col, cell.row)
            if (Math.abs(character.x - center.x) > 1 || Math.abs(character.y - center.y) > 1) {
                character.setPosition(center.x, center.y)
                character.body?.reset(center.x, center.y)
                character.boardX = center.x
                character.boardY = center.y
                character.reset()
                character.onPlacementChange()
            }
        }
    }

    private placeInOpenCell(character: Character) {
        const grid = this.scene.grid
        if (!grid) return

        const rows = [grid.rows - 1, grid.rows - 2, grid.rows - 3].filter((row) => row >= 0)

        for (const row of rows) {
            for (let col = 0; col < grid.cols; col++) {
                const { x, y } = grid.cellToCenter(col, row)
                const taken = this.getChildren().some((candidate) => candidate !== character && candidate.boardX === x && candidate.boardY === y)
                if (taken) continue

                character.boardX = x
                character.boardY = y
                character.setPosition(x, y)
                character.body?.reset(x, y)
                character.reset()
                character.onPlacementChange()
                return
            }
        }
    }

    emitArray() {
        EventBus.emit("characters-change", this.getChildren())
    }

    saveAndEmit() {
        this.saveCurrentCharacters()
        this.emitArray()
    }

    override addAugment(augment: Augment): void {
        super.addAugment(augment)
        augment.onPick(this)
        this.refreshAllStats()
        EventBus.emit("augments-add", augment)
    }

    emitAugments() {
        EventBus.emit("augments-change", Array.from(this.augments.values()))
    }

    benchCharacter(id: string) {
        const character = this.getById(id)
        if (character && !this.bench.isFull()) {
            const dto = character.getDto()
            character.destroy(true)
            this.bench.add(dto)
        }
    }

    isBoardFull(): boolean {
        return this.countActive() >= this.getMaxBoardCharacters()
    }

    resetTraits() {
        const characters = this.getChildren()
        const uniqueCharacters = new Set<string>(characters.map((char) => char.name))

        this.activeTraits = TraitsRegistry.compTraits(Array.from(uniqueCharacters))
        this.activeTraits.forEach((trait) => trait.startApplying(characters))

        this.refreshAllStats()
        EventBus.emit("active-traits", this.activeTraits)
    }
}
