import type { Creature } from "../../creature/Creature"
import { Condition } from "./Condition"
import { bindingByTarget,sustain,type Binding } from "../../systems/Audio/FrostForestAudio"
import { occurrenceId } from "../../systems/Audio/CombatAudio"
import { Freeze } from "./Freeze"
import { FxSprite } from "../../fx/FxSprite"
import { woodlandVisuals, iceVisuals } from "../../fx/visual/EffectVisualRegistry"
import { speciesBind, type BindKind } from "../../systems/Adventure/AdventureSpeciesAbility"

export class WoodlandBind extends Condition {
    readonly kind: "web" | "root"
    private binding?:Binding
    private readonly valid=()=>this.isActive && bindingByTarget.get(this.target)===this.binding
    constructor(target: Creature, user: Creature, kind: "web" | "root", duration: number, private restored=false) {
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
        if(!previous && !this.restored) this.target.scene.audioDirector?.emit(this.kind,this.target,this.user,false,this.target)
        this.restored=false
        this.binding={kind:this.kind,id:occurrenceId({}),remaining:this.duration}
        bindingByTarget.set(this.target,this.binding)
        this.advance(0)
    }
    protected override advance(delta:number){
        if(!this.binding)return
        this.binding.remaining=this.duration-this.totalTimePassed-delta
        if(this.binding.remaining>0)sustain(this.target.scene?.audioDirector,this.target,this.kind,this.binding.id,this.valid)
    }
    override onExpire(){
        super.onExpire()
        const t=this.target
        if(this.binding){
            if(bindingByTarget.get(t)===this.binding)bindingByTarget.delete(t)
            t.scene?.audioDirector?.stopPersistent?.(`bind:${this.binding.id}`)
            this.binding=undefined
        }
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
