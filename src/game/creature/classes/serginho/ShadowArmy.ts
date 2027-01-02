import type {Serginho} from '../Serginho'
import type {Creature} from '../../Creature'
import {MonsterRegistry} from '../../monsters/MonsterRegistry'
import {EventBus} from '../../../tools/EventBus'
import {shadowFx,shadowFxAt} from '../../../fx/SerginhoFx'
import {capacity,quality} from './ShadowRules'
import {capture,ShadowBinding} from './ShadowBinding'
import {selectGuard,type RoyalShadow} from './RoyalGuard'
import {shadowPlacement} from '../../character/ShadowPlacement'
import {allowedCellAt,cellToCenter,confirmedCell} from '../../character/BoardPlacement'
import {ShadowAssimilation} from './ShadowAssimilation'

export class ShadowArmy {
    guard:RoyalShadow[]=[]
    candidates:RoyalShadow[]=[]
    readonly field=new Map<string,ShadowBinding>()
    readonly form:ShadowAssimilation
    private attempted=new Set<string>()
    private order=0
    private engaged=false
    waiting=false
    revision=0
    inspected?:string
    power?:number
    constructor(readonly owner:Serginho){
        this.form=new ShadowAssimilation(owner)
    }
    changed(){this.revision++}
    get limit(){
        const m=this.owner
        return capacity(this.power??m.attributes.power.excluding(this.form.bonus?.ap??0),m.baseAbilityPower)
    }
    get live(){return [...this.field.values()].filter(s=>s.unit.scene&&s.unit.active&&s.unit.health>0)}
    get fighting(){
        if(this.owner.adventureCombat?.fighting)return true
        for(const s of this.field.values())if(s.unit.adventureCombat?.fighting)return true
        return false
    }
    extract(v:Creature){
        const m=this.owner
        if(!m.scene||m.scene.isAdventureReplica||(!m.active&&!this.waiting)||v.team!==m.scene.enemyTeam||v.master||v.health>0||
            this.attempted.has(v.id)||!MonsterRegistry.names().includes(v.name))return
        const boss=v.id==='king'||v.id.startsWith('king:slime:')||('boss' in v && v.boss===true)||!!v.bossRoot
        if((v.isClone||v.id.startsWith('half:'))&&!boss)return
        if(boss&&v.name==='slime'&&v.team.getChildren().some(t=>t!==v&&t.active&&t.health>0&&t.name==='slime'&&
            (t.id==='king'||t.id.startsWith('king:slime:')||(t.bossRoot??t)===(v.bossRoot??v))))return
        this.attempted.add(v.id)
        m.adventureCombat?.engage()
        this.engaged=true
        const result=quality(m.rollDestiny(20),boss)
        if(m.control)m.scene.events.emit('adventure-result',m,{kind:'extraction',floor:m.scene.floor,result:result??'Falha'},v)
        // Tower victory clears the round on the next frame. These clips only use fixed positions.
        const lifetime=m.control?'round':'scene'
        shadowFxAt(m.scene,v,'extract',undefined,lifetime)
        if(!result)return
        const data=capture(v,boss,result,++this.order)
        this.candidates.push(data)
        const shadow=this.create(data,v,v.items)
        shadowFxAt(m.scene,shadow.unit,'rise',undefined,lifetime)
        shadowFx(shadow.unit,boss?'aura':'mark')
        shadowFx(m,'crown')
    }
    create(data:RoyalShadow,p:{x:number;y:number},victimItems?:Creature['items'],suspended?:ShadowBinding['suspension']){
        const binding=new ShadowBinding(this.owner,data,p,victimItems,suspended)
        this.field.set(data.id,binding)
        this.changed()
        return binding
    }
    load(guard:RoyalShadow[]){
        this.guard=guard
        for(const s of guard)this.order=Math.max(this.order,s.order)
        this.changed()
    }
    select(){
        this.load(selectGuard(this.guard,this.candidates,this.limit))
        const retained=new Set(this.guard.map(s=>s.id))
        for(const [id,b] of this.field)if(!retained.has(id)){
            if(b.unit.scene)b.unit.destroy(true)
            this.field.delete(id)
        }
        this.candidates=[]
        this.attempted.clear()
        this.engaged=false
    }
    clear(){
        this.form.end(false)
        for(const {unit} of this.field.values())if(unit.scene)unit.destroy(true)
        this.field.clear()
        this.waiting=false
        this.changed()
    }
    deploy(battle=false){
        const m=this.owner
        if(m.control||!m.scene.grid)return
        if(battle){this.power=m.abilityPower;this.select()}
        if(!this.guard.length)return
        const g=m.scene.grid.geometry()
        shadowPlacement(g,m.team.getChildren(true).filter(u=>u.master!==m),m,this.guard)
        let overflow=0
        for(const s of this.guard){
            if(!s.position&&!battle){
                const displaced=this.field.get(s.id)
                if(displaced?.unit.scene)displaced.unit.destroy(true)
                this.field.delete(s.id)
                continue
            }
            const angle=overflow*2.399963
            const radius=s.position?0:32*Math.sqrt(++overflow)
            const p=s.position?cellToCenter(g,s.position):{x:m.x+radius*Math.cos(angle),y:m.y+radius*Math.sin(angle)}
            const prior=this.field.get(s.id)
            const binding=prior?.unit.scene?prior:this.create(s,p)
            const u=binding.unit
            if(!s.position){
                if(prior?.unit.scene)binding.move(p)
                continue
            }
            u.boardX=p.x;u.boardY=p.y
            u.teleportTo(p.x,p.y)
            if(!battle&&!prior?.unit.scene)this.drag(u)
        }
    }
    private drag(u:Creature){
        const m=this.owner
        u.setInteractive()
        u.on('pointerup',()=>{
            this.inspected=u.royalShadow?.data.id
            this.changed()
            EventBus.emit('select-char',{source:'board',character:m})
        })
        m.scene.input.setDraggable(u)
        u.on('drag',(_:unknown,x:number,y:number)=>{if(m.scene.state==='idle')u.setPosition(x,y)})
        u.on('dragend',(pointer:Phaser.Input.Pointer)=>{
            if(m.scene.state!=='idle')return
            const g=m.scene.grid.geometry(),cell=allowedCellAt(g,pointer.worldX,pointer.worldY)
            if(!cell||pointer.wasCanceled)return u.teleportTo(u.boardX,u.boardY)
            const p=cellToCenter(g,cell)
            const swap=m.team.getChildren(true).find(t=>t!==u&&t.boardX===p.x&&t.boardY===p.y)
            if(swap)m.team.placeAt(swap,{x:u.boardX,y:u.boardY},{refreshStats:true})
            u.boardX=p.x;u.boardY=p.y;u.teleportTo(p.x,p.y)
            swap?.master?.army?.remember()
            this.remember()
            m.team.saveAndEmit()
        })
    }
    remember(){
        const m=this.owner
        if(!m.control&&m.scene.grid&&m.scene.state==='idle')for(const {unit,data} of this.field.values()){
            if(unit.scene)data.position=confirmedCell(m.scene.grid.geometry(),unit.boardX,unit.boardY)??undefined
        }
        return this.guard
    }
    finish(){
        this.form.end(false)
        this.select()
        this.clear()
        this.power=undefined
    }
    died(){
        if(this.waiting)this.form.end()
        else {
            for(const s of this.field.values())shadowFx(s.unit,'dissolve')
            this.clear()
        }
    }
    reborn(){
        this.waiting=false
        for(const s of this.field.values())s.returnToField(true)
        this.changed()
    }
    explore(boss:boolean){
        const m=this.owner
        if(boss||this.waiting||this.form.bonus||this.fighting){
            if(!this.engaged)this.select()
            this.engaged=true
            if(m.active&&this.field.size<this.guard.length)for(const s of this.guard)if(!this.field.has(s.id))this.create(s,m)
            return
        }
        if(this.engaged)this.finish()
        if(m.active&&this.field.size<this.guard.length)for(const s of this.guard)if(!this.field.has(s.id))this.create(s,m)
    }
    view(){
        let absorbed=0
        for(const b of this.field.values())if(b.absorbed)absorbed++
        const assimilation=this.form.bonus?'Assimilação: Sombra própria'+
            (absorbed?` + ${absorbed} sombra${absorbed===1?'':'s'}`:''):undefined
        return {revision:this.revision,limit:this.limit,count:this.guard.length,absorbed,assimilation,units:[...this.guard,...this.candidates].map(s=>{
            const b=this.field.get(s.id)
            const {id,order,species,quality,boss,ability,hp,ad,ap,equipment}=s
            return {id,order,species,quality,boss,ability,hp,ad,ap,equipment,state:!b?'Aguardando':b.absorbed?'Absorvida':b.unit.active?'Em campo':'Caída'}
        })}
    }
    snapshot(){
        return {guard:this.guard,candidates:this.candidates,order:this.order,attempted:[...this.attempted],
            engaged:this.engaged,waiting:this.waiting,bonus:this.form.bonus&&{...this.form.bonus},remaining:this.form.remaining}
    }
    resume(state:ReturnType<ShadowArmy['snapshot']>){
        this.load(state.guard)
        this.candidates=state.candidates
        this.order=state.order
        this.attempted=new Set(state.attempted)
        this.engaged=state.engaged
        this.waiting=state.waiting
        if(state.bonus)this.form.restore({...state.bonus},state.remaining)
    }
}
