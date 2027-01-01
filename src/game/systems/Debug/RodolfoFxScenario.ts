import type { Game } from "../../scenes/Game"
import { CharacterRegistry } from "../../creature/CharacterRegistry"
import { MonsterRegistry } from "../../creature/monsters/MonsterRegistry"
import { RODOLFO_OUTCOMES, RODOLFO_OUTCOME_BANDS, type RodolfoOutcome } from "../../creature/classes/RodolfoDestiny"

export type FatePreview = RodolfoOutcome | "basic" | "all" | "cassio" | "cassio-retarget"

/** Only instantiated inside the arena's disposable in-memory run. */
export class RodolfoFxScenario {
    constructor(
        private readonly scene: Game,
        private action: FatePreview,
        public group: boolean,
    ) {}

    play(action = this.action, group = this.group) {
        const s = this.scene
        this.action = action
        this.group = group
        s.clearFloor()
        s.playerTeam.clear(true, true)
        Phaser.Math.RND.sow(["fate-preview"])
        const rites = action === "cassio" || action === "cassio-retarget"
        const name = rites ? "cassio" : "rodolfo"
        const hero = CharacterRegistry.create(name, s, `preview-${name}`, 384, 460)
        s.playerTeam.add(hero)
        const positions = [
            [384, 300],
            [384, 248],
            [384, 196],
            [436, 300],
            [483, 241],
        ]
        const targets = positions.slice(0, rites ? 3 : group ? positions.length : 1).map(() => {
            const enemy = MonsterRegistry.create("skeleton", s)
            s.enemyTeam.add(enemy)
            return enemy
        })
        s.startRound()
        targets.forEach((enemy, i) => {
            enemy.teleportTo(positions[i][0], positions[i][1])
            enemy.health = enemy.maxHealth = 100000
            enemy.update = () => enemy.updateCharUi()
        })
        hero.teleportTo(384, 460)
        hero.target = targets[0]
        if (action === "cassio" || action === "cassio-retarget") {
            targets[1].health *= .6
            targets[2].health *= .2
            if (action === "cassio-retarget") hero.once("cast", () => s.scheduleRoundCall(200, () => targets[2].die()))
            return
        }
        const spells = action === "all" ? RODOLFO_OUTCOMES : action === "basic" ? [] : [action]
        let index = 0
        const roll = hero.rollDestiny.bind(hero)
        if (spells.length)
            hero.rollDestiny = (max) => {
                const natural = roll(max)
                const spell = spells[index++ % spells.length]
                return spell ? RODOLFO_OUTCOME_BANDS[spell].min : natural
            }
        // The real attack and regeneration trigger the spell. Only the demo accelerates refills.
        hero.manaLocked = action === "basic"
        hero.once("cast", () => {
            hero.manaPerSecond = hero.maxMana / 3
        })
    }
}
