import type { Creature } from "../../creature/Creature"
import { Condition } from "./Condition"
import { Freeze } from "./Freeze"
import { FxSprite } from "../../fx/FxSprite"
import { woodlandVisuals, iceVisuals } from "../../fx/visual/EffectVisualRegistry"
import { speciesBind, type BindKind } from "../../systems/Adventure/AdventureSpeciesAbility"

export class WoodlandBind extends Condition {
    readonly kind: "web" | "root"
    constructor(target: Creature, user: Creature, kind: "web" | "root", duration: number) {
        super({
            target,
            user,
            attributes: [kind === "root" ? "rooted" : "webbed"],
            values: [true],
            duration,
            renderFx: () => new FxSprite(target.scene, target.x, target.y, woodlandVisuals[kind].textureKey, 1, target),
        })
        this.kind = kind
    }
    override onApply(){
        const previous=this.target.rooted||this.target.webbed
        super.onApply()
        if(!previous) this.target.scene.audioDirector?.emit(this.kind,this.target,this.user,false,this.target)
    }
    override onExpire(){
        super.onExpire()
        const t=this.target
        if(this.totalTimePassed>=this.duration && t.active && t.health>0 && !t.rooted && !t.webbed)
            t.scene.audioDirector?.emit("fade",t,t,false,t)
    }
}
/** Applies `kind` explicitly: a boss strike carries its own control, whatever the caster's species. */
export function bind(user: Creature, target: Creature, kind: BindKind = speciesBind(user.name)) {
    const now = user.scene.combatClock.nowMs
    if (!target.active || target.health <= 0 || target.frozen || target.rooted || target.webbed || target.recoverUntil > now) return
    const duration = kind === "freeze" ? 540 : kind === "root" ? 720 : 920
    target.recoverUntil = now + duration + 1200
    if (kind === "freeze") {
        new FxSprite(target.scene, target.x, target.y, iceVisuals.icespike.textureKey, 0.7)
        new Freeze(target, user, duration).start()
    } else new WoodlandBind(target, user, kind, duration).start()
}
