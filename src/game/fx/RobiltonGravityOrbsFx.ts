import type { Creature } from "../creature/Creature"
import { combatNow } from "../systems/CombatClock"
import { RobiltonFx } from "./RobiltonFx"
export class RobiltonGravityOrbsFx extends RobiltonFx {
    private readonly marks: Phaser.GameObjects.Sprite[] = []
    constructor(target: Creature, seed: number) {
        super(target.scene)
        this.add()
        this.follow(() => {
            const seconds = combatNow(this.scene) / 1000,
                n = this.marks.length
            for (let i = 0; i < n; i++) {
                const mark = this.marks[i]
                if (!mark.active) continue
                const angle = seed + seconds * 3.4 + (i * 2 * Math.PI) / n,
                    front = Math.sin(angle)
                mark.setVisible(target.active).setDepth(target.depth + (front > 0 ? 9 : -1))
                mark.setPosition(target.x + Math.cos(angle) * (18 + Math.min(18, n * 1.2)), target.y - 24 + front * (8 + Math.min(10, n * 0.6)))
                mark.setRotation(angle)
            }
        })
    }
    add() {
        if (!this.life.isReleased) this.marks.push(this.part("orb", 0))
    }
}
