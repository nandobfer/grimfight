import { Creature } from "../../creature/Creature"
import { Frozen } from "../../fx/Frozen"
import { sustain } from "../../systems/Audio/IceLightningAudio"
import { occurrenceId } from "../../systems/Audio/CombatAudio"
import { Condition } from "./Condition"

export class Freeze extends Condition {
    // Overlapping conditions share one shell, without restarting its formation.
    private static readonly shells = new WeakMap<Creature, { sprite: Frozen; owners: number; stop:()=>void }>()

    /** A split continues each active layer, with a separate ledger and shell per half. */
    static inherit(source: Creature, clone: Creature): void {
        for (const effect of source.statusEffects) {
            if (!(effect instanceof Freeze) || !effect.isActive) continue
            const remaining = source.status.remainingAfterTick(effect)
            if (remaining > 0) new Freeze(clone, effect.user, remaining, effect.contacts, true).start()
            else effect.contacts?.add(clone)
        }
    }

    constructor(
        target: Creature,
        user: Creature,
        duration: number,
        private readonly contacts?: WeakSet<Creature>,
        private readonly inherited = false
    ) {
        super({
            attributes: ["frozen"],
            values: [true],
            duration: duration,
            target: target,
            user: user,
            renderFx: () => {
                let shell = Freeze.shells.get(target)
                if (!shell?.sprite.active) {
                    shell = { sprite: new Frozen(target.scene, target.x, target.y, target), owners: 0, stop:sustain(target,"iceShell") }
                    shell.sprite.once("destroy",shell.stop)
                    Freeze.shells.set(target, shell)
                }
                shell.owners++
                return shell.sprite
            },
        })
    }

    override onApply(): void {
        super.onApply()
        if (!this.inherited && Freeze.shells.get(this.target)?.owners===1)
            this.target.scene.audioDirector?.emit("freeze",this.target,this.target,false,this.target)
        this.contacts?.add(this.target)
        if (!this.inherited) this.user.emit("freeze-applied", this.target)
    }

    override onExpire() {
        const shell = Freeze.shells.get(this.target)
        if (shell && shell.sprite === this.fxSprite) {
            if (--shell.owners === 0) {
                Freeze.shells.delete(this.target)
                shell.stop()
                if(this.totalTimePassed>=this.duration && this.target.active && this.target.health>0)
                    this.target.scene.audioDirector?.emit("shatter",this.target,this.target,false,this.target,occurrenceId(shell),0)
            }
            else this.fxSprite = undefined
        }
        super.onExpire()
    }
}
