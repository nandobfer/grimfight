import type {Serginho} from '../Serginho'
import {combatNow} from '../../../systems/CombatClock'
import {duration,grants} from './ShadowRules'
import {shadowFx} from '../../../fx/SerginhoFx'
import type {ShadowBinding} from './ShadowBinding'

export class ShadowAssimilation {
    bonus?:ReturnType<typeof grants>
    private until=0
    private sequence=0
    visual?:{
        cast:number
        target:{x:number;y:number;depth:number}
        sources:{id:string;shadow:string;x:number;y:number;depth:number}[]
    }
    get occurrence(){return this.sequence}
    constructor(private readonly owner:Serginho){}
    get remaining(){return this.bonus?Math.max(0,this.until-combatNow(this.owner.scene)):0}
    start(live:ShadowBinding[]){
        const m=this.owner
        if(!m.canStartAbility())return false
        // Own flats will pass through the owner's final multipliers once, in rebuild().
        const b=grants({
            attackDamage:m.unamplifiedAttackDamage,abilityPower:m.attributes.power.subtotal,maxHealth:m.maxHealth
        },live.map(s=>s.unit))
        for(const s of live)s.suspend()
        const before=m.shield
        m.gainShield(b.shield,{healer:m,source:m.abilityName})
        b.shield=m.shield-before
        this.restore(b,duration)
        const sprite=shadowFx(m,'transform')
        if(sprite){
            // The clip can outlive the army. Keep coordinates only, never the suspended units.
            const visual=this.visual={
                cast:this.sequence,target:{x:m.x,y:m.y,depth:m.depth},
                sources:live.map(({unit:u,data})=>({id:u.id,shadow:data.id,x:u.x,y:u.y,depth:u.depth})),
            }
            sprite.once('destroy',()=>{if(this.visual===visual)this.visual=undefined})
        }
        return true
    }
    restore(b:ReturnType<typeof grants>,ms:number){
        this.sequence++
        this.bonus=b
        // Older checkpoints and direct activations may still have a nonempty bar.
        if(this.owner.mana!==0){
            this.owner.mana=0
            this.owner.hud?.showResource(0,this.owner.maxMana)
        }
        this.until=combatNow(this.owner.scene)+ms
        this.rebuild()
        this.paint()
        this.owner.army.changed()
    }
    readonly paint=()=>{
        const m=this.owner,key=this.bonus?'serginho_assimilated':'serginho'
        if(m.scene&&m.texture?.key!==key&&m.frame?.name)m.setTexture(key,m.frame.name,false,false)
    }
    readonly rebuild=()=>{
        const b=this.bonus,m=this.owner
        if(!b)return
        m.attributes.damage.set(this,{flat:b.ad,percent:0})
        m.attributes.power.set('assimilation',{flat:b.ap,percent:0})
        m.attributes.setAssimilationSpeed(b.speed)
    }
    consume(amount:number){
        if(!this.bonus)return 0
        const spent=Math.min(amount,this.bonus.shield)
        this.bonus.shield-=spent
        return spent
    }
    end(returnUnits=true){
        if(!this.bonus)return
        const m=this.owner
        m.attributes.damage.set(this)
        m.attributes.power.set('assimilation')
        m.attributes.setAssimilationSpeed()
        if(m.active)m.loseShield(this.bonus.shield)
        else m.shield=Math.max(0,m.shield-this.bonus.shield)
        this.bonus=undefined
        this.paint()
        if(returnUnits)for(const s of m.army.field.values())s.returnToField()
        m.army.changed()
    }
}
