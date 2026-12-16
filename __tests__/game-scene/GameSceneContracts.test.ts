import { describe, expect, it } from "vitest"
import { readFileSync } from "node:fs"
import { join } from "node:path"

const root = process.cwd()
const sceneDir = join(root, "src/game/scenes")

const contracts = [
    {
        name: "Game Scene",
        sourcePath: join(sceneDir, "Game.ts"),
        contextPath: join(root, "aicontext/game-scene.md"),
        headings: ["### State And Round Lifecycle", "### Floor Progression And Encounters", "### UI Drag Bridge", "### Persistence", "### Cleanup"],
    },
]

function readSource(path: string) {
    return readFileSync(path, "utf8")
}

describe("Game Scene aicontext", () => {
    it.each(contracts)("documents $name without numeric balance values", (contract) => {
        const context = readSource(contract.contextPath)

        for (const heading of contract.headings) {
            expect(context).toContain(heading)
        }

        expect(context).not.toMatch(/[0-9]/)
        expect(context).not.toContain("%")
    })
})

describe("Game Scene contracts", () => {
    it("handles round deferral and combat transitions safely", () => {
        const source = readSource(join(sceneDir, "Game.ts"))

        expect(source).toContain("startRound()")
        expect(source).toContain("this.changeState(\"fighting\")")
        expect(source).toContain("endRoundSoon()")
        expect(source).toContain("this.changeState(\"idle\")")
        expect(source).toContain("this.time.delayedCall(0,")
        expect(source).toContain("this.finishRoundNow()")
    })

    it("manages floor progression and augment triggers", () => {
        const source = readSource(join(sceneDir, "Game.ts"))
        const playerTeamSource = readSource(join(root, "src/game/creature/character/PlayerTeam.ts"))

        expect(source).toContain("onFloorDefeated()")
        expect(source).toContain("this.floor += 1")
        expect(source).toContain("buildFloor()")
        expect(source).toContain("this.playerTeam.grantFloorReward(this.floor, fastVictory)")
        expect(playerTeamSource).toContain("grantFloorReward(floor: number, fastVictory = false)")
        expect(playerTeamSource).toContain("if (floor % 10 === 0)")
        expect(playerTeamSource).toContain("this.scene.changePlayerLives(this.scene.playerLives + 3)")
        expect(source).toContain("generateEncounter(this, this.floor)")
        expect(source).toContain("handleAugmentsFloor()")
        expect(source).toContain("handleArtifactsFloor()")
        expect(source).toContain("handleEnemiesAugments()")
    })

    it("defines the configured starting player lives", () => {
        const source = readSource(join(sceneDir, "Game.ts"))

        expect(source).toContain("export const starting_player_lives = 10")
        expect(source).toContain("playerLives = starting_player_lives")
        expect(source).toContain("this.playerLives = starting_player_lives")
    })

    it("exposes board size as a derived player team rule instead of floor progression", () => {
        const source = readSource(join(sceneDir, "Game.ts"))

        expect(source).toContain("get max_characters_in_board()")
        expect(source).toContain("this.playerTeam?.getMaxBoardCharacters()")
        expect(source).not.toContain("this.max_characters_in_board = Math.min(max_characters_in_board, this.floor)")
    })

    it("seeds an empty player board with one random character", () => {
        const source = readSource(join(sceneDir, "Game.ts"))

        expect(source).toContain("if (this.playerTeam.getLength() === 0)")
        expect(source).toContain("this.generateFirstCharacter()")
        expect(source).toContain("generateFirstCharacter()")
        expect(source).toContain("CharacterRegistry.random(this)")
        expect(source).toContain("this.playerTeam.add(randomCharacter)")
        expect(source).toContain("this.grid.updateCharacterCount()")
    })

    it("runs a battle timer that accelerates overtime and rewards fast victories", () => {
        const source = readSource(join(sceneDir, "Game.ts"))
        const playerTeamSource = readSource(join(root, "src/game/creature/character/PlayerTeam.ts"))

        expect(source).toContain("new BattleTimer(")
        expect(source).toContain("this.battleTimer.tick(delta)")
        expect(source).toContain("this.startBattleTimer()")
        expect(source).toContain("this.stopBattleTimer()")
        expect(source).toContain("this.resetBattleTimer()")
        expect(source).toContain("this.applyGameSpeed()")
        expect(source).toContain("getBattleTimerSnapshot()")
        expect(playerTeamSource).toContain("calculateFloorVictoryReward(floor, fastVictory)")
    })

    it("drives per-frame rules from one combat clock scaled with the game speed", () => {
        const source = readSource(join(sceneDir, "Game.ts"))
        const groupSource = readSource(join(root, "src/game/creature/CreatureGroup.ts"))

        expect(source).toContain("combatClock = new CombatClock()")
        expect(source).toContain("events.on(Phaser.Scenes.Events.PRE_UPDATE, advance)")
        expect(source).toContain("events.off(Phaser.Scenes.Events.PRE_UPDATE, advance)")
        expect(source).toContain("events.once(Phaser.Scenes.Events.SHUTDOWN, uninstall)")
        expect(source).toContain("events.once(Phaser.Scenes.Events.DESTROY, uninstall)")
        expect(source).toContain("this.combatClock.advance(delta)")
        expect(source).toContain("this.combatClock.setSpeed(safeFactor)")
        // Phaser keeps scaling its own systems; the clock never multiplies them again.
        expect(source).toContain("this.time.timeScale = safeFactor")
        expect(source).toContain("this.pendingPhysicsTimeScale = 1 / safeFactor")
        expect(source).toContain("applyPhysicsTimeScale(this.physics.world as unknown as ArcadeWorldTimingLike, this.pendingPhysicsTimeScale)")
        expect(source).not.toContain("this.physics.world.timeScale =")
        // The tween manager keeps its own wall clock: the paused interval is excluded by TweenClockResync.
        expect(source).toContain("this.installTweenClockResync()")
        expect(source).not.toContain("\"ParticleEmitterManager\"")
        // The battle timer keeps its contract: it counts real combat time.
        expect(source).toContain("this.battleTimer.tick(delta)")

        expect(groupSource).toContain("override preUpdate(time: number, delta: number)")
        expect(groupSource).toContain("super.preUpdate(combatNow(this.scene, time), combatDelta(this.scene, delta))")
    })

    it("does not time combat rules with the real loop clock", () => {
        const audited = [
            "src/game/creature/classes/Ragnaros.ts",
            "src/game/creature/classes/Robilton.ts",
            "src/game/creature/classes/Silvia.ts",
            "src/game/creature/classes/Maricuri.ts",
            "src/game/fx/EdnoSpectralShield.ts",
            "src/game/fx/RenewingMistChannel.ts",
            "src/game/fx/VitalDrainChannel.ts",
            "src/game/systems/Traits/FeralTrait.ts",
        ]

        for (const path of audited) {
            const source = readSource(join(root, path))
            const withoutClockFallback = source.replace(/combatNow\([^()]*\.time\.now\)/g, "")
            expect(withoutClockFallback, path).not.toContain("time.now")
        }
    })

    it("renders the battle timer through Phaser instead of the React overlay", () => {
        const source = readSource(join(sceneDir, "Game.ts"))
        const hudSource = readSource(join(root, "src/game/ui/BattleTimerHud.ts"))
        const uiSource = readSource(join(root, "src/ui/Ui.tsx"))

        expect(source).toContain("new BattleTimerHud(this)")
        expect(source).toContain("this.battleTimerHud.update(this.battleTimer)")
        expect(source).toContain("this.battleTimerHud?.destroy()")
        expect(source).not.toContain("battle-timer")
        expect(source).not.toContain("battleTimerBroadcast")
        expect(hudSource).toContain("scene.add")
        expect(hudSource).toContain("Phaser.GameObjects.Text")
        expect(uiSource).not.toContain("BattleTimer")
    })

    it("cleans up persistent listeners on scene shutdown", () => {
        const source = readSource(join(sceneDir, "Game.ts"))

        expect(source).toContain("sceneLifecycle.once(this.events, Phaser.Scenes.Events.SHUTDOWN, disposeOnSceneEnd)")
        expect(source).toContain("sceneLifecycle.once(this.events, Phaser.Scenes.Events.DESTROY, disposeOnSceneEnd)")
        expect(source).toContain("EventBus.off(\"get-progress\"")
        expect(source).toContain("EventBus.off(\"ui-drag-start\"")
        expect(source).toContain("EventBus.off(\"bench-drop\"")
    })

    it("saves and loads game state via localStorage", () => {
        const source = readSource(join(sceneDir, "Game.ts"))

        expect(source).toContain("saveProgress()")
        expect(source).toContain("if (this.isHydratingSavedRun) return")
        expect(source).toContain("writeRunStorage(\"progress\"")
        expect(source).toContain("loadProgress()")
        expect(source).toContain("localStorage.getItem(\"progress\"")
        expect(source).toContain("claimedItemChoiceFloors")
        expect(source).toContain("saveRecord()")
        expect(source).toContain("localStorage.setItem(\"gamerecords\"")
    })

    it("hydrates saved characters before allowing persistence side effects", () => {
        const source = readSource(join(sceneDir, "Game.ts"))

        expect(source).toContain("isHydratingSavedRun = false")
        expect(source).toContain("this.isHydratingSavedRun = true")
        expect(source).toContain("hydrateOrDiscard(character, dto)")
        expect(source).toContain("this.playerTeam.add(character)")
        expect(source).toContain("this.isHydratingSavedRun = false")
    })

    it("marks floor item choices as claimed after the chosen item is accepted", () => {
        const source = readSource(join(sceneDir, "Game.ts"))

        expect(source).toContain("if (this.claimedItemChoiceFloors.has(this.floor)) return")
        expect(source).toContain("this.pendingItemChoiceFloor = this.floor")
        expect(source).toContain("claimPendingItemChoiceReward()")
        expect(source).toContain("this.claimedItemChoiceFloors.add(this.pendingItemChoiceFloor)")
    })
})
