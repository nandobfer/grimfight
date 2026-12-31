import { describe, expect, it } from "vitest"
import { readFileSync } from "node:fs"
import { resolve } from "node:path"

const read = (path: string) => readFileSync(resolve(__dirname, "../..", path), "utf8")

/** Source of the method whose declaration starts with `signature` (brace matched). */
function methodBody(source: string, signature: string): string {
    const start = source.indexOf(signature)
    if (start < 0) throw new Error(`not found: ${signature}`)
    const open = source.indexOf("{", start + signature.length - 1)
    let depth = 0
    for (let index = open; index < source.length; index++) {
        if (source[index] === "{") depth += 1
        if (source[index] === "}") {
            depth -= 1
            if (depth === 0) return source.slice(start, index + 1)
        }
    }
    throw new Error(`unbalanced: ${signature}`)
}

const game = read("src/game/scenes/Game.ts")
const creature = read("src/game/creature/Creature.ts")
const group = read("src/game/creature/CreatureGroup.ts")

describe("movement contracts", () => {
    it("has no team-vs-team overlaps and puts every combatant group, summons included, against the walls", () => {
        const physics = methodBody(game, "configurePhysics() {")
        expect(physics).not.toMatch(/physics\.add\.overlap\(/)
        for (const team of ["this.playerTeam", "this.enemyTeam", "this.playerTeam.minions", "this.enemyTeam.minions"]) {
            expect(physics).toContain(`this.physics.add.collider(this.walls, ${team}, undefined, this.shouldCollideWithArenaWall, this)`)
        }
    })

    it("steers from the neighbor index without scanning the field or allocating vectors", () => {
        const avoid = methodBody(creature, "avoidOtherCharacters() {")
        expect(avoid).toContain("queryAvoidanceNeighbors(")
        expect(avoid).not.toContain("getChildren")
        expect(avoid).not.toContain("new Phaser.Math.Vector2")
        expect(avoid).not.toMatch(/\[\.\.\./)
        // the legacy scan only runs for the debug comparison
        expect(avoid).toContain('this.scene.movementStrategy === "legacy"')
    })

    it("judges a held unit on completed physics steps only", () => {
        expect(methodBody(creature, "avoidOtherCharacters() {")).toContain("this.scene.physicsProgress?.nowMs")
        expect(methodBody(game, "protected installPhysicsProgress() {")).toContain("world.on(WORLD_STEP_EVENT, step)")
        expect(methodBody(game, "protected installPhysicsProgress() {")).toContain("world.off(WORLD_STEP_EVENT, step)")
    })

    it("measures the avoidance cadence on the combat clock, which follows the game speed", () => {
        expect(methodBody(creature, "avoidOtherCharacters() {")).toContain("combatNow(this.scene)")
        expect(methodBody(creature, "avoidOtherCharacters() {")).not.toContain("this.scene.time.now")
        expect(methodBody(game, "protected installCombatClock() {")).toContain("this.combatClock.advance(delta)")
        expect(methodBody(game, "setGameSpeed(factor: number) {")).toContain("this.combatClock.setSpeed(safeFactor)")
    })

    it("keeps summons spawned inside the arena walls they collide with", () => {
        const summon = read("src/game/systems/Summon.ts")
        expect(summon).toContain("resolveSpawn(summon,")
        expect(read('src/game/creature/classes/Chichi.ts')).toContain('resolveSpawn(clone,')
        expect(read('src/game/creature/monsters/Slime.ts')).toContain('resolveSpawn(clone,')
        expect(methodBody(game, "createBackground() {")).toContain("this.arenaBounds = this.arena.bounds")
    })

    it("uses squared distances for range checks and target choice", () => {
        const targeting = read("src/game/creature/components/CreatureTargeting.ts")
        expect(methodBody(targeting, "isTargetWithin(range: number): boolean {")).toContain("isWithinRange(")
        const find = methodBody(targeting, "findEnemyByDistance(closest = true): Creature | undefined {")
        expect(find).toContain("pickTargetByDistance(")
        expect(find).not.toContain("Distance.Between")
    })

    it("re-indexes whenever a unit moves, appears or disappears outside physics", () => {
        for (const signature of ["teleportTo(x: number, y: number) {", "dashTo(x: number, y: number, onComplete?: Function, speed = 200) {", "pounceToTarget(target: Creature, onComplete?: () => void, followRange?: number) {", "die() {", "revive(deatheater=false) {", "reset() {"]) {
            expect(methodBody(creature, signature)).toContain("this.markMovedOutsidePhysics()")
        }
        expect(methodBody(creature, "markMovedOutsidePhysics() {")).toContain("combatProximity?.invalidate()")
        for (const signature of ["override add(child: Creature, addToScene?: boolean): this {", "override remove(", "override clear(removeFromScene?: boolean, destroyChild?: boolean) {"]) {
            expect(methodBody(group, signature)).toContain("combatProximity?.invalidate()")
        }
    })

    it("drops indexed neighbors on every phase change, floor rebuild and shutdown", () => {
        expect(methodBody(game, "changeState(state: GameState) {")).toContain("this.combatProximity?.clear()")
        expect(methodBody(game, "clearFloor() {")).toContain("this.combatProximity?.clear()")
        expect(methodBody(game, "disposeSceneBindings() {")).toContain("this.combatProximity?.clear()")
        // gameOver rebuilds through clearFloor
        expect(methodBody(game, "gameOver(saveRecord = true) {")).toContain("this.clearFloor()")
    })

    it("keeps the crowd and Rodolfo scenarios isolated like the soak: no manual rounds, rewards or records", () => {
        expect(methodBody(game, "isDebugSessionActive() {")).toContain(
            "return Boolean(this.soakSession || this.crowdSession || this.rodolfoDemo || this.tideDemo)"
        )
        // victory loot is skipped by the progression itself while a debug session owns the run
        const progression = read("src/game/systems/Run/RunProgression.ts")
        expect(methodBody(progression, "completeFloor(fastVictory: boolean): void {")).toContain("if (!host.isDebugSessionActive())")
        for (const signature of ["handleEnemiesAugments() {", "handleAugmentsFloor() {", "handleArtifactsFloor() {", "saveRecord() {"]) {
            expect(methodBody(game, signature)).toContain("if (this.isDebugSessionActive()) return")
        }
        expect(methodBody(game, "disposeSceneBindings() {")).toContain("this.crowdScenario?.dispose()")
    })
})
