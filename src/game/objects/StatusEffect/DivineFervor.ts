import type { Creature } from "../../creature/Creature"
import { DivineFervorFx } from "../../fx/DivineFervorFx"
import { during } from "../../systems/Audio/CombatAudio"
import { WeaponEnchantment } from "./WeaponEnchantment"
import { fervor, type FervorState } from "./FervorState"

export class DivineFervor extends WeaponEnchantment {
    readonly attackSpeedPercent=fervor.speed
    private empowered=false
    private fx?:DivineFervorFx
    private readonly shutdown=()=>this.expire()

    private constructor(owner:Creature) {
        super({target:owner,user:owner,duration:fervor.prayer+fervor.duration})
    }

    static current(owner:Creature) {
        if (owner.name==="godric"||owner.name==="remulo") for(const effect of owner.statusEffects)
            if(effect instanceof DivineFervor)return effect
    }

    static apply(owner:Creature, saved?:FervorState) {
        const effect=this.current(owner) ?? new DivineFervor(owner)
        if(!effect.isActive)effect.start()
        effect.totalTimePassed=saved
            ? (saved.phase==="prayer"?fervor.prayer:effect.duration)-saved.remaining : 0
        if(effect.totalTimePassed<fervor.prayer){
            if(effect.empowered)effect.removeBonus()
            effect.empowered=false
            owner.casting=true
            owner.stopMoving()
            owner.play({key:`${owner.name}-casting-${owner.facing}`,repeat:0,startFrame:Math.floor(effect.totalTimePassed*7/fervor.prayer)})
        }
        effect.sync()
        return effect
    }

    snapshot():FervorState {
        return this.empowered ? {phase:"active",remaining:this.duration-this.totalTimePassed}
            : {phase:"prayer",remaining:fervor.prayer-this.totalTimePassed}
    }

    override onApply() {
        this.fx=new DivineFervorFx(this.target)
        this.target.on("afterAttack",this.hit)
        this.target.scene.events.once("shutdown",this.shutdown)
    }

    override rebuildBonus() {
        if(this.empowered)super.rebuildBonus()
    }

    private readonly hit=(victim?:Creature)=>{
        const u=this.target
        if(!this.empowered || !this.isActive || !u.active || u.health<=0 || u.scene.state!=="fighting" ||
            !victim?.active || victim.health<=0 || victim.isInvulnerable)return
        const {value,crit}=u.calculateDamage(u.abilityPower*fervor.ratio)
        // CreatureCombat already paints HolyHit and publishes the impact.
        during(u,{victim,silent:true},()=>victim.takeDamage(value,u,"holy",crit,false,u.abilityName))
    }

    private sync() {
        if(!this.empowered && this.totalTimePassed>=fervor.prayer){
            this.empowered=true
            this.target.casting=false
            super.rebuildBonus(false)
            this.target.idle()
        }
        this.fx?.seek(this.totalTimePassed,this.empowered)
    }

    override update(delta:number) {
        super.update(delta)
        if(this.isActive)this.sync()
    }

    override onExpire() {
        if(!this.empowered)this.target.casting=false
        this.target.scene?.events.off("shutdown",this.shutdown)
        this.target.off("afterAttack",this.hit)
        this.removeBonus()
        this.fx?.destroy()
        this.fx=undefined
        super.onExpire()
    }
}
