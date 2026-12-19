import { Creature } from "../../creature/Creature"
import { Frozen } from "../../fx/Frozen"
import { Condition } from "./Condition"

export class Freeze extends Condition {
    // Overlapping conditions share one shell, without restarting its formation.
    private static readonly shells = new WeakMap<Creature, { sprite: Frozen; owners: number }>()

    constructor(target: Creature, user: Creature, duration: number) {
        super({
            attributes: ["frozen"],
            values: [true],
            duration: duration,
            target: target,
            user: user,
            renderFx: () => {
                let shell = Freeze.shells.get(target)
                if (!shell?.sprite.active) {
                    shell = { sprite: new Frozen(target.scene, target.x, target.y, target), owners: 0 }
                    Freeze.shells.set(target, shell)
                }
                shell.owners++
                return shell.sprite
            },
        })
    }

    override onApply(): void {
        super.onApply()
        this.user.emit("freeze-applied", this.target)
    }

    override onExpire() {
        const shell = Freeze.shells.get(this.target)
        if (shell && shell.sprite === this.fxSprite) {
            if (--shell.owners === 0) Freeze.shells.delete(this.target)
            else this.fxSprite = undefined
        }
        super.onExpire()
    }
}
