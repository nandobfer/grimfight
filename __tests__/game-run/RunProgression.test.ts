import { describe, expect, it, vi } from "vitest"
import {
    grantVictoryLoot,
    isAugmentOfferFloor,
    isEnemyAugmentFloor,
    isItemChoiceFloor,
    RunProgression,
    RunProgressionHost,
    STARTING_PLAYER_GOLD,
    STARTING_PLAYER_LIVES,
    VICTORY_LOOT_CHANCE_PERCENT,
    VICTORY_LOOT_ROLLS,
} from "../../src/game/systems/Run/RunProgression"
import { calculateDefeatConsolationGold, calculateFloorVictoryExtraLives, calculateFloorVictoryReward } from "../../src/game/creature/character/floorReward"
import { isBossFloor } from "../../src/game/tools/BossFloor"

/** Scene side of the progression: applies the rewards the way PlayerTeam/Game do, and records calls. */
function createRun(options: { debug?: boolean; rolls?: number[] } = {}) {
    const calls: string[] = []
    const rolls = [...(options.rolls ?? [])]
    let progression!: RunProgression
    const host: RunProgressionHost & { loot: number[]; saves: number; runsEnded: number } = {
        loot: [],
        saves: 0,
        runsEnded: 0,
        isDebugSessionActive: () => Boolean(options.debug),
        grantVictoryReward: (floor, fast) => {
            calls.push(`reward:${floor}:${fast}`)
            progression.gold += calculateFloorVictoryReward(floor, fast).totalGold
            const extraLives = calculateFloorVictoryExtraLives(floor)
            if (extraLives > 0) progression.lives += extraLives
            calls.push("store")
        },
        rollLootPercent: () => rolls.shift() ?? 100,
        grantLoot: (components) => {
            host.loot.push(components)
            calls.push(`loot:${components}`)
        },
        changeLives: (lives) => {
            progression.lives = lives
            calls.push(`lives:${lives}`)
        },
        grantDefeatConsolation: (floor) => {
            progression.gold += calculateDefeatConsolationGold(floor)
            calls.push(`consolation:${floor}`)
        },
        advanceToFloor: (floor) => void calls.push(`floor:${floor}`),
        resetFloor: () => void calls.push("reset-floor"),
        endRun: () => {
            host.runsEnded += 1
            calls.push("end-run")
            progression.startNewRun()
        },
        saveProgress: () => {
            host.saves += 1
            calls.push("save")
        },
    }
    progression = new RunProgression(host)
    return { progression, host, calls }
}

describe("run progression rules", () => {
    it("never offers augments and the item choice on the same floor", () => {
        for (let floor = 1; floor <= 60; floor++) {
            expect(isAugmentOfferFloor(floor) && isItemChoiceFloor(floor), `floor ${floor}`).toBe(false)
        }
        expect(Array.from({ length: 60 }, (_, index) => index + 1).some(isAugmentOfferFloor)).toBe(true)
        expect(Array.from({ length: 60 }, (_, index) => index + 1).some(isItemChoiceFloor)).toBe(true)
        expect(isEnemyAugmentFloor(1)).toBe(false)
    })

    it("grants victory loot in roll order, a component per successful roll", () => {
        const grants: number[] = []
        const rolls = [VICTORY_LOOT_CHANCE_PERCENT, VICTORY_LOOT_CHANCE_PERCENT + 1, 1]
        let consumed = 0
        grantVictoryLoot(2, () => rolls[consumed++], (components) => grants.push(components))

        expect(consumed).toBe(VICTORY_LOOT_ROLLS)
        expect(grants).toEqual([1, 1])
    })

    it("grants the first victory's loot without rolling", () => {
        const grants: number[] = []
        let consumed = 0
        grantVictoryLoot(1, () => (consumed++, 1), (components) => grants.push(components))

        expect(consumed).toBe(0)
        expect(grants).toHaveLength(1)
        expect(grants[0]).toBeGreaterThan(0)
    })
})

describe("RunProgression transitions", () => {
    it("applies a victory once: reward, loot, next floor and one save, in that order", () => {
        const { progression, host, calls } = createRun({ rolls: [1, 100, 100] })
        progression.restore({ floor: 3, playerGold: 0, playerLives: 5, claimedItemChoiceFloors: [] })

        progression.completeFloor(true)

        expect(progression.floor).toBe(4)
        expect(progression.gold).toBe(calculateFloorVictoryReward(3, true).totalGold)
        expect(progression.lives).toBe(5)
        expect(host.loot).toEqual([1])
        expect(host.saves).toBe(1)
        expect(calls).toEqual(["reward:3:true", "store", "loot:1", "floor:4", "save"])
    })

    it("adds the boss lives once on a boss floor victory", () => {
        const { progression } = createRun()
        const boss = Array.from({ length: 30 }, (_, index) => index + 1).find(isBossFloor)!
        progression.restore({ floor: boss, playerGold: 0, playerLives: 2, claimedItemChoiceFloors: [] })

        progression.completeFloor(false)

        expect(progression.lives).toBe(2 + calculateFloorVictoryExtraLives(boss))
        expect(calculateFloorVictoryExtraLives(boss)).toBeGreaterThan(0)
        expect(progression.floor).toBe(boss + 1)
    })

    it("skips the loot while a debug session owns the run", () => {
        const { progression, host } = createRun({ debug: true, rolls: [1, 1, 1] })
        progression.restore({ floor: 1, playerGold: 0, playerLives: 5, claimedItemChoiceFloors: [] })

        progression.completeFloor(false)

        expect(host.loot).toEqual([])
        expect(progression.floor).toBe(2)
    })

    it("applies a defeat once: one life less, the consolation, the same floor again", () => {
        const { progression, host, calls } = createRun()
        progression.restore({ floor: 6, playerGold: 0, playerLives: 3, claimedItemChoiceFloors: [] })

        expect(progression.loseRound()).toBe("continue")

        expect(progression.lives).toBe(2)
        expect(progression.floor).toBe(6)
        expect(progression.gold).toBe(calculateDefeatConsolationGold(6))
        expect(host.saves).toBe(1)
        expect(calls).toEqual(["lives:2", "consolation:6", "reset-floor", "save"])
    })

    it("ends the run once when the last life is lost, without the consolation", () => {
        const { progression, host, calls } = createRun()
        progression.restore({ floor: 12, playerGold: 40, playerLives: 1, claimedItemChoiceFloors: [10] })

        expect(progression.loseRound()).toBe("game-over")

        expect(host.runsEnded).toBe(1)
        expect(calls).not.toContain("consolation:12")
        expect({ floor: progression.floor, gold: progression.gold, lives: progression.lives }).toEqual({
            floor: 1,
            gold: STARTING_PLAYER_GOLD,
            lives: STARTING_PLAYER_LIVES,
        })
        expect(progression.claimedItemChoiceFloors.size).toBe(0)
    })

    it("starts the store PRD counter at zero, restores it and resets it only for a new run", () => {
        const { progression } = createRun()
        expect(progression.storePrdMisses).toBe(0)

        progression.restore({ floor: 3, playerGold: 0, playerLives: 5, claimedItemChoiceFloors: [], storePrdMisses: 4 })
        expect(progression.storePrdMisses).toBe(4)

        // Older progress states without the field start from zero.
        progression.restore({ floor: 3, playerGold: 0, playerLives: 5, claimedItemChoiceFloors: [] })
        expect(progression.storePrdMisses).toBe(0)

        progression.storePrdMisses = 5
        progression.startNewRun()
        expect(progression.storePrdMisses).toBe(0)
    })

    it("restarts the store PRD counter when the last life ends the run", () => {
        const { progression } = createRun()
        progression.restore({ floor: 12, playerGold: 40, playerLives: 1, claimedItemChoiceFloors: [], storePrdMisses: 5 })

        expect(progression.loseRound()).toBe("game-over")
        expect(progression.storePrdMisses).toBe(0)
    })

    it("accepts one augment of the current offer, once", () => {
        const { progression } = createRun()
        const floor = Array.from({ length: 20 }, (_, index) => index + 1).find(isAugmentOfferFloor)!
        progression.restore({ floor, playerGold: 0, playerLives: 5, claimedItemChoiceFloors: [] })
        const offers = [{ chosenFloor: 0 }, { chosenFloor: 0 }]

        expect(progression.augmentOfferDue([])).toBe(true)
        progression.offerAugments(offers)

        expect(progression.takeAugmentOffer({ chosenFloor: 0 })).toBe(false)
        expect(progression.takeAugmentOffer(offers[0])).toBe(true)
        expect(progression.takeAugmentOffer(offers[0])).toBe(false)
        expect(progression.takeAugmentOffer(offers[1])).toBe(false)
        // once one is chosen on this floor, nothing is offered again
        expect(progression.augmentOfferDue([{ chosenFloor: floor }])).toBe(false)
    })

    it("replaces only the rerolled slot and accepts the displayed instance once", () => {
        const { progression } = createRun()
        const first = {}, second = {}, replacement = {}
        progression.offerAugments([first, second])
        expect(progression.rerollAugment(0, first, () => replacement)).toBe(replacement)
        expect(progression.takeAugmentOffer(first)).toBe(false)
        expect(progression.takeAugmentOffer(replacement)).toBe(true)
        expect(progression.takeAugmentOffer(second)).toBe(false)

        progression.offerAugments([first, second])
        expect(progression.rerollAugment(0, first, () => replacement)).toBe(replacement)
        expect(progression.takeAugmentOffer(second)).toBe(true)
    })

    it("draws only for a matching slot, once per slot and offer", () => {
        const { progression } = createRun()
        const first = {}, second = {}
        const draw = vi.fn(() => ({}))
        progression.offerAugments([first, second])
        expect(progression.rerollAugment(1, first, draw)).toBeUndefined()
        expect(progression.rerollAugment(-1, first, draw)).toBeUndefined()
        const replacement = progression.rerollAugment(0, first, draw)!
        expect(replacement).toBeDefined()
        expect(progression.rerollAugment(0, replacement, draw)).toBeUndefined()
        expect(progression.rerollAugment(1, second, draw)).toBeDefined()
        expect(progression.takeAugmentOffer(replacement)).toBe(true)
        expect(progression.rerollAugment(0, replacement, draw)).toBeUndefined()
        expect(draw).toHaveBeenCalledTimes(2)
    })

    it("refuses an augment offered on a floor that was already left", () => {
        const { progression } = createRun({ rolls: [100, 100, 100] })
        const floor = Array.from({ length: 20 }, (_, index) => index + 1).find(isAugmentOfferFloor)!
        progression.restore({ floor, playerGold: 0, playerLives: 5, claimedItemChoiceFloors: [] })
        const offers = [{ chosenFloor: 0 }]
        progression.offerAugments(offers)

        progression.completeFloor(false)

        const draw = vi.fn(() => ({ chosenFloor: 0 }))
        expect(progression.rerollAugment(0, offers[0], draw)).toBeUndefined()
        expect(draw).not.toHaveBeenCalled()
        expect(progression.takeAugmentOffer(offers[0])).toBe(false)
    })

    it("claims the special item once per floor, only an offered item", () => {
        const { progression } = createRun()
        const floor = Array.from({ length: 30 }, (_, index) => index + 1).find(isItemChoiceFloor)!
        progression.restore({ floor, playerGold: 0, playerLives: 5, claimedItemChoiceFloors: [] })

        expect(progression.claimItemChoice("floor", "expired", "sword")).toBe(false)
        expect(progression.itemChoiceDue()).toBe(true)
        const { id } = progression.offerItemChoice(["sword", "bow"])
        expect(progression.pendingItemChoiceFloor).toBe(floor)

        expect(progression.claimItemChoice("floor", id, "rod")).toBe(false)
        expect(progression.claimItemChoice("floor", id, "bow")).toBe(true)
        expect(progression.claimItemChoice("floor", id, "sword")).toBe(false)
        expect(progression.claimedItemChoiceFloors.has(floor)).toBe(true)
        expect(progression.pendingItemChoiceFloor).toBeUndefined()
        // a claimed floor never reopens the choice (also after reloading the save)
        expect(progression.itemChoiceDue()).toBe(false)
        progression.restore({ floor, playerGold: 0, playerLives: 5, claimedItemChoiceFloors: [floor] })
        expect(progression.itemChoiceDue()).toBe(false)
    })

    it("keeps both anvils after defeat and expires their identities on victory or reset", () => {
        const { progression: run } = createRun()
        const floor = run.offerItemChoice(["bow"])
        const augment = run.offerItemChoice(["bow"], "augment")
        run.loseRound()
        expect(run.pendingItemChoices).toEqual({ floor, augment })
        expect(run.claimItemChoice("floor", augment.id, "bow")).toBe(false)
        expect(run.claimItemChoice("augment", floor.id, "bow")).toBe(false)
        run.completeFloor(false)
        expect(run.pendingItemChoices).toBeUndefined()
        run.offerItemChoice(["bow"], "augment")
        expect(run.claimItemChoice("augment", augment.id, "bow")).toBe(false)
        run.startNewRun()
        expect(run.pendingItemChoices).toBeUndefined()
    })
})
