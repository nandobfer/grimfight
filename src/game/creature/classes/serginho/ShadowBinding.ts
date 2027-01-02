import {MonsterRegistry} from '../../monsters/MonsterRegistry'
import {ItemRegistry} from '../../../systems/Items/ItemRegistry'
import {Thiefsgloves} from '../../../systems/Items/completed/Thiefsgloves'
import {saveItem} from '../../../systems/Items/SavedItem'
import {computeCR} from '../../../tools/ChallengeRating'
import {CREATURE_PROFILE_KEYS,type CreatureBaseStats} from '../../CreatureProfile'
import type {Creature} from '../../Creature'
import type {RoyalShadow} from './RoyalGuard'
import type {Quality} from './ShadowRules'
import type {Serginho} from '../Serginho'
import {resolveSpawn} from '../../../systems/Movement/Spawn'
import {shadowFx,shadowMark} from '../../../fx/SerginhoFx'

const magicWeight=.5
export function capture(v:Creature,boss:boolean,quality:Quality,order:number):RoyalShadow{
    const source=boss?MonsterRegistry.definition(v.name).profile:v
    const base={} as CreatureBaseStats
    for(const k of CREATURE_PROFILE_KEYS)if(k!=='abilityName')base[k]=source[k]
    return {id:Phaser.Utils.String.UUID(),species:v.name,base,quality,order,boss,
        equipment:[...v.items].filter(i=>!i.temporarySource).map(saveItem),strength:0,hp:0,ad:0,ap:0,ability:v.abilityName}
}
export class ShadowBinding {
    readonly unit
    absorbed=false
    returnCast?:number
    revived=false
    constructor(readonly owner:Serginho,readonly data:RoyalShadow,point:{x:number;y:number},victimItems?:Creature['items']){
        const u=this.unit=MonsterRegistry.create(data.species,owner.scene)
        u.master=owner
        owner.team.minions.add(u)
        for(const key of CREATURE_PROFILE_KEYS)if(key!=='abilityName')u[key]=data.base[key]
        if(data.boss)u.baseScale*=1.12
        u.reset()
        u.royalShadow=this
        for(const [index,i] of data.equipment.entries()){
            const item=ItemRegistry.create(i,u.scene,true)
            item.inherited=true
            item.id=`shadow:${data.id}:${index}`
            if(owner.control)item.expedition={hits:0,elapsed:0,spent:false,preview:false}
            u.equipment.attach(item)
        }
        u.refreshStats()
        u.health=u.maxHealth
        u.setTint(data.boss?0xe3a2ff:data.quality==='Comum'?0x744698:data.quality==='Elite'?0x9254db:0xc170ff)
        data.ad=u.attackDamage
        data.ap=u.abilityPower
        data.hp=u.maxHealth
        data.strength=computeCR({baseMaxHealth:u.maxHealth,baseAttackDamage:u.attackDamage+magicWeight*u.abilityPower,
            baseArmor:u.armor,baseCritChance:u.critChance,baseCritDamageMultiplier:u.critDamageMultiplier,
            baseAttackSpeed:u.attackSpeed,baseSpeed:u.speed,baseAttackRange:u.attackRange})
        // Only a new deployment rolls. The victim's temporary pieces never enter the guard DTO.
        if(u.scene.state==='fighting')for(const item of u.items){
            if(item instanceof Thiefsgloves&&!item.expedition){
                if(victimItems){
                    for(const piece of victimItems)if(piece.temporarySource==='thiefsgloves')
                        item.attachShadowPiece(u,ItemRegistry.create(saveItem(piece),u.scene,true))
                }else{
                    item.equipRandomItem(u)
                    item.equipRandomItem(u)
                }
                u.refreshStats()
                u.health=u.maxHealth
                break
            }
        }
        if(owner.control)owner.scene.events.emit('adventure-summon',u)
        this.move(point)
        if(u.scene?.textures?.exists?.('fx-serginho-mark')){
            if(data.boss)u.addGlow(0xaa33ff,1.5)
            const mark=shadowMark(u.scene,data)
            const events=u.scene.events
            const follow=()=>mark.setVisible(u.active&&u.visible).setPosition(u.x,u.y+5).setDepth(u.depth+2)
            events.on('postupdate',follow)
            u.once('destroy',()=>{events.off('postupdate',follow);mark.destroy()})
        }
        u.on('died',()=>owner.army.changed())
    }
    get walkingSpeed(){return Math.max(this.unit.speed,this.owner.speed)}
    move(point:{x:number;y:number}){
        const p=resolveSpawn(this.unit,point)
        if(p)this.unit.teleportTo(p.x,p.y)
    }
    suspend(){
        const u=this.unit
        this.returnCast=undefined
        shadowFx(u,'absorb',this.owner)
        this.absorbed=true
        u.stopMoving()
        u.animator.stop()
        u.target=undefined
        u.attacking=u.casting=false
        u.active=u.visible=u.canBeTargeted=u.body.enable=false
        u.hud?.setVisible(false)
        u.markMovedOutsidePhysics()
    }
    returnToField(revive=false){
        const u=this.unit
        if(!u.scene)return
        if(revive){
            if(this.revived||u.active||this.absorbed)return
            this.revived=true
            u.revive(true)
            u.health=u.maxHealth*.5
        }else if(!this.absorbed)return
        this.absorbed=false
        u.active=u.visible=u.canBeTargeted=u.body.enable=true
        this.move(this.owner)
        u.hud?.setVisible(true)
        u.hud?.showHealth()
        u.idle()
        const clip=shadowFx(u,revive?'revive':'return')
        if(!revive&&clip){
            const cast=this.owner.army.form.occurrence
            this.returnCast=cast
            clip.once('destroy',()=>{if(this.returnCast===cast)this.returnCast=undefined})
        }
    }
}
