import {bind} from '../../../objects/StatusEffect/WoodlandBind'
import {dungeons} from '../Dungeon/DungeonThemeRegistry'
import type { Game } from "../../../scenes/Game"
import type { Creature } from "../../../creature/Creature"
import { MonsterRegistry } from "../../../creature/monsters/MonsterRegistry"
import { EventBus } from "../../../tools/EventBus"
import { Lifetime } from "../../../tools/Lifetime"
import { sounds } from "../../Audio/AudioCatalog"
import { characterDisplayName } from "../../../creature/CharacterDisplayName"
import { ItemRegistry } from "../../Items/ItemRegistry"
import { bodyExtentsOf } from "../../Movement/ArenaBounds"
import type { Interactive } from "../AdventureInteraction"
import { generate, world, type Config } from "../Dungeon/DungeonGenerator"
import type { DungeonNavigation } from "../Dungeon/DungeonNavigation"
import type { Participant } from "../Multiplayer/AdventureReplication"
import type { AdventureSession } from "../Multiplayer/AdventureSession"
import type { AdventureEconomyReplication } from "../Multiplayer/AdventureEconomyReplication"
import type { AdventureParty } from "../Party/AdventureParty"
import type { Pilot, Point } from "../AdventureTypes"
import { AdventureExpedition, type Phase } from "./AdventureExpedition"
import { AdventurePersistence, AdventureRoster, previewMode } from "./AdventurePersistence"
import { AdventureBoss, drawStrike, type Strike } from "./AdventureBoss"
import { bossBalance, scaleEnemy } from "./AdventureBalance"
import { AdventureBossEffects } from './AdventureBossEffects'
import { bossPattern, bossPlan, type AdventureBossPlan } from './AdventureBossPlan'
import { bossReference, promoteBoss } from './AdventureBossPromotion'
import { AdventureBossGroup, type BossGroupState } from './AdventureBossGroup'
import { AdventureWarningRelay } from './AdventureWarningRelay'
import { TempleAbyssAudio } from "../../Audio/TempleAbyssAudio"
import { matchesLairStrike } from "../../Audio/DragonsLairAudio"
import { hit } from "../../MonsterAttacks/StrikeGeometry"
import { nativeStrike } from "../../Audio/TempleAbyssAudioCatalog"
import { rage as rageSound } from "../../Audio/InfernoNecropolisAudio"
import { BossStrikeAudio } from "../../Audio/BossStrikeAudio"

type Channel = { from: Participant; to: Participant; start: number; point: Point; cancel: () => void }
export type ExpeditionView = {
    sentAt?:number
    full?:boolean
    carrier?:string
    transition?: "battle" | "won" | "restore" | "descend"
    bossesDefeated: number
    phase: Phase
    revision: number
    ready?: string[]
    names?: string[]
    warning: string
    // Counts warning publications, so the same text after a new failed attempt shows again.
    warned?: number
    hp: number
    max: number
    /** Procedural name of the floor boss, the same for every participant. */
    title?: string
    rage: boolean
    attack?: string
    bossDamage?: number
    progress?: number
    revivals?: { from: Pilot; to: Pilot; progress: number }[]
    strike?: Strike
    sequence?: number
    impact?: Strike
    floor?: number
    preview: boolean
}
export class ExpeditionRuntime {
    readonly nativeAudio=new TempleAbyssAudio()
    private readonly sound=new BossStrikeAudio()
    private restored=-1
    private heardRage=false
    private soundActor(){
        if(this.economy.authority) return this.group.rotation.carrier
        const id=this.view?.carrier
        if(id==="king") return this.king
        if(this.plan.monster==="slime" && id?.startsWith("king:slime:"))
            return this.game.enemyTeam.getChildren(true).find(u=>u.id===id)
    }
    floorGroup?: ReturnType<AdventureParty['difficultyGroup']>
    bossGroup?: ReturnType<AdventureParty['difficultyGroup']>
    private readonly effects: AdventureBossEffects
    private readonly commonEffects=new Map<Creature, {fx:AdventureBossEffects; sequence:number; warning?:Strike}>()
    private readonly commonResolved = new Map<Creature, number>()
    private readonly pendingImpacts = new Map<Creature, { strike: Strike; sequence: number; until: number; phase: string }>()
    private static readonly visibilityGraceMs = 250
    private readonly breaths=new Set<{life:Lifetime;until:number}>()

    // Observe authority even when the host has muted its own mixer. The reliable
    // stop follows the impact on the same channel, including very short freezes.
    private watchBreath(actor:Creature,id:"drake"|"elder-breath",sequence:number){
        if(!this.session || !this.economy.authority || !actor.visible)return
        const life=new Lifetime()
        const duration=Math.max(sounds[`${id}-burst`].duration,sounds[`${id}-tail`].duration)
        const entry={life,until:performance.now()+duration*1000+150}
        this.breaths.add(entry)
        life.add(()=>this.breaths.delete(entry))
        life.bindTo(actor,["died","destroy"])
        life.once(actor,"frozen",()=>{
            life.dispose()
            if(actor.visible && actor.active && performance.now()<=entry.until)
                this.session?.send("common-impact",{floor:this.config.floor,actor:actor.id,stopBreath:id,sequence},false)
        })
    }

    private commonEffect(unit: Creature, sequence: number) {
        let entry = this.commonEffects.get(unit)
        if (!entry) {
            entry = { fx: new AdventureBossEffects(this.game, 'dragons-lair'), sequence }
            this.commonEffects.set(unit, entry)
        }
        return entry
    }

    private readonly commonImpact = (unit: Creature, strike: Strike, victims?:ReadonlySet<Creature>) => {
        const sequence = strike.commonSequence
        if(nativeStrike(unit.name) && sequence && this.economy.authority){
            if(this.session) this.nativeAudio.queueImpact(unit,sequence,this.config.floor,strike,victims)
            return
        }
        if (!sequence || !Number.isSafeInteger(sequence) || !strike.dragonArt || sequence <= (this.commonResolved.get(unit) ?? 0)) return
        this.commonResolved.set(unit, sequence)
        if (!this.economy.authority) {
            // Reliable confirmation can precede the fast frame. Only draw after local sight is updated.
            this.pendingImpacts.set(unit, { strike, sequence, phase: this.flow.phase,
                until: this.game.combatClock.nowMs + ExpeditionRuntime.visibilityGraceMs })
            return
        }
        this.session?.send('common-impact', { floor: this.config.floor, actor: unit.id, strike, sentAt:performance.now() })
        if(unit.name==="drake")this.watchBreath(unit,"drake",sequence)
        if (!unit.active || !unit.visible || !['explore','battle'].includes(this.flow.phase)) return
        this.presentCommonImpact(unit, strike, sequence)
    }

    afterReveal() {
        if(this.breaths?.size)for(const entry of this.breaths)if(performance.now()>entry.until)entry.life.dispose()
        if(this.flow.phase==="battle" || this.flow.phase==="explore"){
            if(this.economy.authority && this.session) this.nativeAudio.publish(this.session,this.config.floor,this.party)
            else this.nativeAudio.reveal(this.session?.clockUncertaintyMs)
        }
        else this.nativeAudio.clear()
        if(this.game.audioDirector){
            const host=!!this.economy.authority
            const actor=this.soundActor()
            const s=host?this.boss.strike:this.view?.strike
            const seq=host?this.boss.sequence:this.view?.sequence??0
            if(this.flow.phase==="battle" && actor && s && (host || this.view?.floor===this.config.floor))
                this.sound.update(actor,this.plan.attacks[s.kind],s,seq,seq===this.restored,host?undefined:this.replicaDue,
                    host?0:this.session?.clockUncertaintyMs)
            else if(!this.view?.impact || host) this.sound.cancel()
            if(!this.heardRage && (host?this.boss.enraged:this.view?.rage)){
                this.heardRage=true
                const key=actor && (actor.name==="seraph"?"seraphRage":actor.name==="devourer"?"devourerRage":
                    actor.name==="glacial_guardian"?"ice-rage":actor.name==="ancient_ent"?"wood-rage":rageSound(actor.name))
                if(this.flow.phase==="battle" && actor?.visible && actor.active && key)
                    this.game.audioDirector.play(key,actor,actor)
            }
        }
        if (!this.pendingImpacts.size) return
        const now = this.game.combatClock.nowMs
        for (const [unit, pending] of this.pendingImpacts) {
            const valid = now < pending.until && unit.active && pending.phase === this.flow.phase &&
                (pending.phase === 'explore' || pending.phase === 'battle') &&
                (unit.control?.warning?.commonSequence ?? 0) <= pending.sequence
            if (valid && !unit.visible) continue
            this.pendingImpacts.delete(unit)
            if (valid) this.presentCommonImpact(unit, pending.strike, pending.sequence)
        }
    }

    private presentCommonImpact(unit: Creature, strike: Strike, sequence: number) {
        const entry = this.commonEffect(unit, sequence)
        if (sequence < entry.sequence) return
        entry.sequence = sequence
        entry.warning = undefined
        entry.fx.resolve(strike, sequence)
    }

    applyCommonImpact(data: unknown) {
        const packet = data as { floor: number; actor: string; strike: Strike; species?:string; sequence:number; sentAt:number; position?:{x:number;y:number}; heroHit?:boolean; stopBreath?:string }
        if(packet?.stopBreath){
            if(this.economy.authority || packet.floor!==this.config.floor || !Number.isSafeInteger(packet.sequence))return
            if(packet.stopBreath==="elder-breath"){
                if(this.resolved===packet.sequence && this.view?.carrier===packet.actor)this.sound.interruptBreath()
            }else if(packet.stopBreath==="drake"){
                const unit=this.game.enemyTeam.getChildren().find(u=>u.id===packet.actor)
                if(unit && this.commonResolved.get(unit)===packet.sequence)this.nativeAudio.interruptBreath(unit,packet.sequence)
            }
            return
        }
        if(packet?.species && nativeStrike(packet.species)){
            if(this.economy.authority || packet.floor!==this.config.floor || !this.session ||
                !Number.isFinite(packet.sentAt) || !["battle","explore"].includes(this.flow.phase))return
            const u=this.game.enemyTeam.getChildren().find(u=>u.id===packet.actor && u.name===packet.species)
            const local=this.economy.local
            const victim=packet.heroHit===true && local?.encounter.playerId===this.session.id ? local.unit : undefined
            if(u) this.nativeAudio.confirm(u,packet.sequence,this.session.hostAge(packet.sentAt,"upper"),packet.position,victim)
            return
        }
        if (this.economy.authority || packet?.floor !== this.config.floor || !packet.strike?.dragonArt) return
        const actor = this.game.enemyTeam.getChildren().find(u => u.id === packet.actor)
        if (actor) {
            const s=packet.strike, seq=s.commonSequence
            if(this.session && Number.isFinite(packet.sentAt) && seq && seq>(this.commonResolved.get(actor)??0) &&
                matchesLairStrike(actor,s) && (this.flow.phase==="battle" || this.flow.phase==="explore")){
                const hero=this.game.audioDirector?.hero
                this.nativeAudio.confirm(actor,seq,this.session.hostAge(packet.sentAt,"upper"),
                    actor.name==="kobold_bomber"?s.points[0]:s.origin,hero && hit(s,hero)?hero:undefined,packet.sentAt)
            }
            this.commonImpact(actor,s)
        }
    }
    private resolved = -1
    private flow = new AdventureExpedition()
    get bossesDefeated() {
        return this.flow.bossesDefeated(this.config.floor)
    }
    get ruler(){return this.king}
    get phase(){return this.flow.phase}
    get voting(){return this.economy.authority ? !!this.flow.vote : Array.isArray(this.view?.ready)}
    get musicRevision(){return this.flow.revision}
    get furious(){return this.economy.authority ? this.boss.enraged : !!this.view?.rage}
    get gateBounds(){return this.gate.bounds}
    snapshot(){
        const now=this.game.combatClock.nowMs,vote=this.flow.vote
        return {phase:this.flow.phase,revision:this.flow.revision,boss:this.boss.snapshot(),group:this.group.snapshot() as BossGroupState|undefined,
            ...this.groups(),
            channels:[...this.channels.values()].map(ch=>({from:ch.from.seat,to:ch.to.seat,elapsed:now-ch.start,point:ch.point})),
            vote:vote&&{remaining:Math.max(0,vote.until-now),all:this.party.humans.map(p=>p.seat),ready:this.party.humans.filter(p=>vote.ready.includes(p.encounter.playerId)).map(p=>p.seat)}}
    }
    groups(): Pick<ExpeditionRuntime, 'floorGroup' | 'bossGroup'> {
        return { floorGroup: this.floorGroup, bossGroup: this.bossGroup }
    }
    resume(s:ReturnType<ExpeditionRuntime['snapshot']>){
        this.floorGroup = s.floorGroup
        this.bossGroup = s.bossGroup
        this.flow.resume(s.phase,s.revision)
        this.room(s.phase==='won')
        this.boss.resume(s.boss)
        this.restored=this.boss.sequence
        this.heardRage=this.boss.enraged
        if (this.king.active && !this.nav.clear(this.king,this.king,bodyExtentsOf(this.king))) this.king.teleportTo(this.center.x,this.center.y)
        this.deliver(true)
        const humans=this.party.humans,now=this.game.combatClock.nowMs
        const vote=s.vote
        if(vote?.remaining&&vote.all.length===humans.length&&humans.every(p=>vote.all.includes(p.seat)&&p.unit.active)){
            this.flow.vote={all:humans.map(p=>p.encounter.playerId),ready:humans.filter(p=>vote.ready.includes(p.seat)).map(p=>p.encounter.playerId),until:now+vote.remaining,composition:this.composition()}
        }
        for(const ch of s.channels){
            const from=humans.find(p=>p.seat===ch.from),to=humans.find(p=>p.seat===ch.to)
            if(from?.unit.active&&to&&!to.unit.active)this.revive(from,to,now-ch.elapsed,ch.point)
        }
    }
    saveError=''
    private readonly gate
    private readonly center
    private readonly king
    private readonly boss
    readonly group: AdventureBossGroup
    private readonly promoted
    private readonly art
    private readonly markers
    private shrines = new Map<Interactive, Participant>()
    private channels = new Map<Participant, Channel>()
    private text = ""
    private warned = 0
    private get warning() {
        return this.text
    }
    private set warning(text: string) {
        this.text = text
        if (text) this.warned++
    }
    private last = ""
    private next = 0
    private disposed = false
    private preview = ['expedition','a08','a09','a10'].includes(previewMode()??'')
    view?: ExpeditionView
    private replicaDue?:number
    constructor(
        private game: Game,
        private config: Config,
        private nav: DungeonNavigation,
        private party: AdventureParty,
        private economy: AdventureEconomyReplication,
        private session: AdventureSession | undefined,
        private roster: AdventureRoster,
        private reload: (config: Config) => void,
        readonly plan: AdventureBossPlan,
    ) {
        economy.expedition = this
        this.gate = nav.geo.doors.find((d) => d.bounds.gate)!
        this.center = world(nav.geo.map.room("chefe"))
        this.king = MonsterRegistry.create(plan.monster, game)
        const originals = Object.values(dungeons).map((d) => d.boss as string)
        const original = originals.includes(plan.monster)
        this.promoted = promoteBoss(plan.monster, MonsterRegistry.definition(plan.monster).profile,
            bossReference(["skeleton_king", "glacial_guardian", "ancient_ent"].map((name) => MonsterRegistry.definition(name).profile)), original)
        this.group = new AdventureBossGroup(game, this.king, party.people[0].encounter, nav, bossPattern(plan), bind, !original)
        this.boss = this.group.boss as AdventureBoss
        this.group.center = this.center
        this.effects = new AdventureBossEffects(game,config.theme)
        if (economy.authority) game.events.on('common-impact', this.commonImpact)
        this.boss.onImpact = (strike,sequence) => {
            this.sound.resolve(this.group.rotation.carrier,this.plan.attacks[strike.kind],strike,sequence)
            this.effects.resolve(strike,sequence)
            this.sync(undefined,strike)
            if(this.plan.attacks[strike.kind]==="elder-breath")
                this.watchBreath(this.group.rotation.carrier,"elder-breath",sequence)
        }
        this.art = game.add.graphics().setDepth(-0.5)
        this.markers = game.add.graphics().setDepth(11600)
        const k = this.king,
            c = this.center
        this.boss.center = c
        k.control = this.boss
        k.id = "king"
        k.disableInteractive()
        k.baseScale = 1.65 * bossBalance.size
        k.setScale(k.baseScale)
        k.hud?.placeAbove(30*k.baseScale,40*k.baseScale)
        game.enemyTeam.add(k)
        // Every half of a Slime must fall: the encounter ends once, on the lineage's last death.
        if (economy.authority) this.group.onDefeated = () => {
            if (this.flow.phase === 'battle') party.defeated('king')
        }
        Object.assign(k, this.promoted)
        k.refreshStats()
        k.teleportTo(c.x, c.y)
        k.setActive(false).setVisible(false)
        k.body.enable = false
        k.hud?.setVisible(false)
        const items = nav.geo.interaction.elements
        items.push({
            id: -500,
            verb: 'Descer',
            label: `Descer para o andar ${config.floor + 1}`,
            bounds: { x: c.x - 44, y: c.y - 218, width: 88, height: 54 },
            available: () => this.flow.phase === "won",
            activate: () => {},
        })
        party.people.forEach((p, i) => {
            const u = p.unit
            const shrine: Interactive = {
                id: -510 - i,
                verb: 'Reanimar',
                label: `Reanimar ${characterDisplayName(p.pilot)}`,
                get bounds() {
                    return { x: u.x - 22, y: u.y - 22, width: 44, height: 44 }
                },
                available: (actor) => {
                    if (u.active || u.adventureCombat?.revival) return false
                    const rescuer = actor ? party.people.find(person => person.unit === actor) : this.economy.local
                    return !!rescuer && this.canRevive(rescuer, p)
                },
                activate: () => {},
            }
            this.shrines.set(shrine, p)
            items.push(shrine)
        })
        this.room(false)
        EventBus.on("expedition-action", this.action)
    }
    private room(open: boolean) {
        const { x, y } = this.center,
            g = this.art.clear()
        if (this.config.theme === 'dragons-lair') {
            g.fillStyle(0x2a1618).fillEllipse(x,y-211,204,115)
            for(let i=0;i<7;i++) {
                const w=53+5*i
                g.fillStyle(open?0xffbd49:0x755046).fillRect(x-w,y-254+i*13,w*2,9)
            }
            for(const side of [-1,1]) for(let i=0;i<4;i++) {
                const cx=x+side*(72+i*7), cy=y-245+i*21
                g.fillStyle(0xf4d29b).fillTriangle(cx,cy,cx+side*17,cy+9,cx-side*14,cy+16)
            }
            return
        }
        if (this.config.theme === 'celestial-temple' || this.config.theme === 'abyssal-void') {
            const sky = this.config.theme === 'celestial-temple', light = sky ? 0xffdf79 : 0x6bfffa
            g.fillStyle(sky ? 0x354572 : 0x170e38).fillEllipse(x,y-214,196,110)
            for (let i=0; i<7; i++) {
                const half = 30+i*4
                g.fillStyle(open ? light : sky ? 0x999db5 : 0x65488f, .45+i*.08).fillRect(x-half,y-253+i*13,half*2,9)
            }
            for (const side of [-1,1]) {
                const cx=x+side*90
                g.lineStyle(3,light).strokeCircle(cx,y-222,21)
                g.fillStyle(light)
                if (sky) g.fillCircle(cx,y-222,14)
                else g.fillTriangle(cx-10,y-224,cx,y-251,cx+8,y-208)
            }
            return
        }
        if(this.config.theme==='infernal-throne'||this.config.theme==='necropolis'){
            const fire=this.config.theme==='infernal-throne', glow=fire?0xffb749:0x78ffda
            g.fillStyle(fire?0x31141a:0x151a30,.96).fillRect(x-57,y-264,114,99)
            for(let i=0;i<7;i++){
                g.fillStyle(open?glow:0x635e65,.35+i*.085).fillRect(x-27-i*4,y-253+i*13,54+i*8,9)
            }
            for(const side of [-1,1]){
                const a=x+side*92
                g.fillStyle(fire?0x862c18:0x33445b).fillRect(a-12,y-240,24,64)
                g.fillStyle(glow).fillTriangle(a-13,y-232,a,y-268,a+13,y-232)
                if(!fire)g.lineStyle(3,glow).strokeCircle(a,y-232,17)
            }
            return
        }
        if(this.config.theme!=='dark-dungeon'){
            const ice=this.config.theme==='frozen-cathedral',glow=ice?0x95edff:0xc7e861
            g.fillStyle(ice?0x122443:0x1e2b18,.95).fillRoundedRect(x-58,y-266,116,108,18)
            for(let i=0;i<7;i++)g.fillStyle(open?glow:0x536371,.35+i*.09).fillRect(x-26-i*3,y-246+i*12,52+i*6,8)
            for(const side of [-1,1]){
                const a=x+side*112
                for(let j=0;j<8;j++){
                    const theta=j*Math.PI/4,dx=Math.cos(theta),dy=Math.sin(theta)
                    if(ice)g.fillStyle(glow,.72).fillTriangle(a-6*dy,y-216+6*dx,a+6*dy,y-216-6*dx,a+dx*42,y-216+dy*42)
                    else g.fillStyle(j%2?0x66843e:0x436b34).fillEllipse(a+dx*24,y-216+dy*27,22,29)
                }
                g.lineStyle(3,glow).strokeCircle(a,y-216,20)
            }
            return
        }
        g.fillStyle(0x120c19, 0.8).fillRect(x - 55, y - 265, 110, 105)
        for (let i = 0; i < 6; i++) g.fillStyle(open ? 0x369aab : 0x47404e).fillRect(x - 28 - i * 3, y - 219 + i * 10, 56 + i * 6, 7)
        for (const side of [-1, 1]) {
            const a = x + side * 130
            g.fillStyle(0x63152e)
                .fillRect(a - 24, y - 265, 48, 89)
                .fillTriangle(a - 24, y - 176, a + 24, y - 176, a, y - 154)
            g.lineStyle(3, 0xba8344)
                .strokeRect(a - 23, y - 264, 46, 84)
                .strokeCircle(a, y - 222, 12)
            g.fillStyle(0xcab995)
                .fillCircle(a, y - 134, 9)
                .fillRect(a - 15, y - 124, 30, 4)
            g.fillStyle(0x151329)
                .fillCircle(a - 4, y - 134, 3)
                .fillCircle(a + 4, y - 134, 3)
            g.fillStyle(0x42eeff, 0.23)
                .fillCircle(x + side * 55, y - 236, 27)
                .fillStyle(0x94fcff)
                .fillCircle(x + side * 55, y - 236, 6)
        }
        if (!open)
            g.fillStyle(0x3d1226)
                .fillRect(x - 32, y - 260, 64, 89)
                .lineStyle(5, 0xcc9145)
                .strokeRect(x - 32, y - 260, 64, 89)
                .fillStyle(0xad763a)
                .fillTriangle(x - 39, y - 256, x + 39, y - 256, x, y - 283)
    }
    private present(p: Participant) {
        return !this.session || !!this.session.lobby.find(p.encounter.playerId)
    }
    private online(p: Participant) {
        return !this.session || !!this.session.lobby.find(p.encounter.playerId)?.online
    }
    private composition() {
        return (
            this.party.humans.map((p) => p.encounter.playerId + this.online(p) + p.unit.active).join(",") +
            "|" +
            [...this.party.npc].map(([id, n]) => id + ":" + n.unit.active).join(",")
        )
    }
    locked(id: string) {
        return !!this.flow.vote?.ready.includes(id)
    }
    allowsDebug(p: Participant) {
        if (this.flow.vote || this.flow.phase === 'lost' || this.flow.phase === 'loading' || this.disposed) return false
        for (const channel of this.channels.values()) if (channel.from === p) return false
        return true
    }
    private revive(from:Participant,to:Participant,start:number,point:Point){
        const cancel=()=>{
            from.unit.off('damage-taken',cancel)
            this.channels.delete(to)
        }
        this.channels.set(to,{from,to,start,point,cancel})
        from.unit.on('damage-taken',cancel)
    }
    private canRevive(from: Participant, victim: Participant) {
        if (victim.unit.active || !this.online(victim)) return false
        if (!this.economy.authority) return !this.view?.ready &&
            !this.view?.revivals?.some(ch => ch.from === from.seat || ch.to === victim.seat)
        if (this.flow.vote || this.channels.has(victim)) return false
        for (const channel of this.channels.values()) if (channel.from === from) return false
        return true
    }
    use(p: Participant, item: Interactive) {
        const victim = this.shrines.get(item)
        if (victim) {
            if (victim.unit.adventureCombat?.revival || !this.canRevive(p, victim)) return true
            this.revive(p,victim,this.game.combatClock.nowMs,{x:p.unit.x,y:p.unit.y})
            return true
        }
        if (item !== this.gate && item.id !== -500) return false
        const people = this.party.humans
        if (people.some((h) => !h.unit.active || !this.online(h))) this.warning = "Reanime os aliados ou aguarde a reconexão."
        else {
            this.warning = item.id === -500 && this.economy.authority!.market.ground.length ? "Itens no chão serão perdidos." : ""
            this.flow.call(
                people.map((h) => h.encounter.playerId),
                this.game.combatClock.nowMs,
                this.composition(),
            )
        }
        this.sync()
        return true
    }
    private action = (action: string) => {
        const data = [this.flow.revision, action]
        if (!this.economy.authority) return this.session?.send("vote", data)
        if (action === "ready" || action === "cancel") return this.vote(this.economy.local.encounter.playerId, data)
        if (!this.preview || this.flow.phase !== "explore") return
        if (action === "gate") this.place(false)
        if (action === "fill") this.party.prepareGroup()
        if (action === "fall") {
            const u = this.party.humans.find((p) => p.unit.active)?.unit
            if (u) {
                u.health = 0
                u.die()
            }
        }
        if (action === "gear") {
            const a = this.economy.authority
            for (const p of this.party.humans) {
                const w = a.players.get(p.encounter.playerId)!
                a.prepare(w)
                this.economy.gear.sync(p.unit, w.equipped)
            }
            this.economy.changed()
        }
        if (action === "save") this.warning = `Checkpoint: ${this.roster.saved?.config.floor ?? "nenhum"}`
        if (Number.isSafeInteger(+action) && +action > 1) this.descend(+action)
    }
    vote(id: string, data: unknown) {
        const f = this.flow
        if (!Array.isArray(data) || data[0] !== f.revision || !f.vote?.all.includes(id)) return
        f.check(this.game.combatClock.nowMs, this.composition())
        if (data[1] === "cancel") {
            f.cancel()
            this.warning = ""
        }
        if (data[1] === "ready" && f.confirm(id, data[0])) {
            if (f.phase === "won") return this.descend(this.config.floor + 1, true)
            if (!this.place(true)) {
                this.warning = "Entrada bloqueada"
                return
            }
            f.phase = "battle"
            this.warning = ""
            const k = this.king
            const group = this.party.difficultyGroup()
            this.bossGroup = group
            scaleEnemy(k, this.config.floor, group.humans.length, group.npcs.length, true, this.promoted)
            k.setActive(true).setVisible(true)
            k.body.enable = true
            k.refreshStats()
            k.health = k.maxHealth
            this.group.begin()
            this.session?.send('boss-bases', { group, bases: [k.baseMaxHealth,k.baseAttackDamage,k.baseAbilityPower] })
            k.hud?.setVisible(true)
            k.teleportTo(this.center.x, this.center.y)
            this.game.audioDirector?.progression.start(f.revision)
            return this.sync(undefined, undefined, false, "battle")
        }
        this.sync()
    }
    private place(inside: boolean) {
        const c = this.center,
            b = this.gate.bounds,
            g = { x: b.x + b.width / 2, y: b.y + b.height / 2 }
        const dx = b.width < b.height ? Math.sign(g.x - c.x) : 0,
            dy = b.height < b.width ? Math.sign(g.y - c.y) : 0
        const all = [...this.party.humans.map((p) => p.unit), ...[...this.party.npc.values()].map((n) => n.unit)].filter((u) => u.active)
        if (!inside) {
            const u = all[0],
                e = bodyExtentsOf(u)
            if (!u) return false
            for (const d of [65, 60, 74, 82, 90, 100, 112])
                for (const offset of [66, -66, 50, -50, 0, 76, -76, 32, -32]) {
                    const p = { x: g.x + dx * d + dy * offset, y: g.y + dy * d + dx * offset }
                    if (!this.nav.clear(p, p, e)) continue
                    const r = this.party.recruit.bounds
                    if (Math.hypot(Math.max(0, r.x - p.x, p.x - r.x - r.width), Math.max(0, r.y - p.y, p.y - r.y - r.height)) <= d - 32) continue
                    u.teleportTo(p.x, p.y)
                    return true
                }
            return false
        }
        const points = all.map((_, i) => {
            const offset = [1, 0, -1][i % 3] * 56,
                d = 184 - (i < 3 ? 0 : 60),
                origin = c
            return { x: origin.x + dx * d + dy * offset, y: origin.y + dy * d + dx * offset }
        })
        for(const minion of this.game.playerTeam.minions.getChildren(false,true)){
            const candidates=Array.from({length:64},(_,i)=>{
                const offset=(i%8-3.5)*45,d=80+Math.floor(i/8)*44
                return {x:c.x+dx*d+dy*offset,y:c.y+dy*d+dx*offset}
            })
            const p=candidates.find(p=>points.every(q=>Math.hypot(q.x-p.x,q.y-p.y)>40)&&this.nav.clear(p,p,bodyExtentsOf(minion))&&this.nav.clear(c,p,bodyExtentsOf(minion)))
            if(!p)continue
            points.push(p)
            all.push(minion)
        }
        if (!this.nav.clear(c,c,bodyExtentsOf(this.king)) || !all.every((u, i) => this.nav.clear(points[i], points[i], bodyExtentsOf(u)))) {
            return false
        }
        for (const p of this.party.humans) {
            this.economy.disconnect(p)
            p.view = undefined
            p.epoch++
        }
        all.forEach((u, i) => {
            u.stopMoving()
            u.target = undefined
            u.teleportTo(points[i].x, points[i].y)
        })
        this.economy.changed(true)
        return true
    }
    destination?:number
    private descend(floor: number, confirmedVote = false) {
        if (this.flow.phase === "loading" || this.disposed) return
        const config = { ...this.config, floor }
        try {
            this.party.flushExperience()
            generate(config)
            for (const p of this.party.humans) {
                const wallet = this.economy.authority!.players.get(p.encounter.playerId)!
                this.roster.seat(p.seat).wallet = { ...wallet, playerId: p.seat }
                this.roster.seat(p.seat).stance=p.unit.stance
            }
            const saved = this.roster.snapshot(
                config,
                this.party.snapshot().members.map(({ name, serial, owner, level, xp, total }) => ({
                    experience: { level, xp, total },
                    equipped: structuredClone(this.party.npc.get(serial)!.gear.equipped),
                    stance:this.party.npc.get(serial)!.unit.stance,
                    name,
                    serial,
                    owner: this.party.people.find((p) => p.encounter.playerId === owner)?.seat ?? (owner as Pilot),
                })),
                this.party.experience.snapshot(),
            )
            const armies=[...this.party.humans.map(p=>[p.seat,p.unit] as const),...[...this.party.npc].map(([i,n])=>[`npc:${i}`,n.unit] as const)]
            for(const [id,u] of armies)if(u.army){
                u.army.select()
                ;(saved.guards??={})[id]=structuredClone(u.army.guard)
            }
            saved.returns = this.economy.authority!.pendingReturns()
            saved.goldRemainder = this.economy.authority!.goldRemainder
            // The entry checkpoint already names the next boss, avoiding the species just faced.
            saved.boss = bossPlan(config, floor === this.config.floor + 1 ? this.plan.monster : undefined)
            saved.version=3
            saved.generator=2
            new AdventurePersistence(ItemRegistry).write(this.roster.saved, saved)
            this.roster.saved = saved
        } catch {
            this.warning = "Falha ao salvar. Verifique o espaço e outras abas e tente novamente."
            this.sync()
            return
        }
        if(confirmedVote && this.flow.phase==="won" && floor===this.config.floor+1)this.destination=floor
        this.flow.phase = "loading"
        this.sync(undefined,undefined,false,this.destination?"descend":undefined)
        queueMicrotask(() => {
            if (!this.disposed) this.reload(config)
        })
    }
    private raise(u: Creature, fraction: number) {
        if(u.adventureCombat)u.adventureCombat.revival=0
        if (!u.active) {
            u.body.enable = true
            u.revive()
            u.casting = u.attacking = false
            u.idle()
            u.setVisible(true)
            u.hud?.setVisible(true)
        }
        u.health = u.maxHealth * fraction
        u.hud?.showHealth()
    }
    tick(delta: number) {
        const now = this.game.combatClock.nowMs,
            f = this.flow
        if (this.economy.authority) {
            if (f.vote) f.check(now, this.composition())
            for (const p of this.party.people)
                if (f.vote && this.locked(p.encounter.playerId)) {
                    p.encounter.command = undefined
                    p.unit.stopMoving()
                    if (p.view) p.controller.prepare(p.view, p.pilot, true)
                }
            for (const [to, ch] of this.channels) {
                const p = ch.from,
                    u = p.unit,
                    cmd = p.encounter.command
                if (
                    !this.online(p) ||
                    !this.online(to) ||
                    !u.active ||
                    to.unit.active ||
                    cmd?.moveX ||
                    cmd?.moveY ||
                    Math.hypot(u.x - ch.point.x, u.y - ch.point.y) > 2 ||
                    Math.hypot(u.x - to.unit.x, u.y - to.unit.y) > 130
                ) {
                    ch.cancel()
                    continue
                }
                p.encounter.command = undefined
                if (p.view) p.controller.prepare(p.view, p.pilot, true)
                if (now - ch.start >= 3000) {
                    ch.cancel()
                    to.unit.revivalProtectionUntil = now + 1500
                    this.raise(to.unit, 0.35)
                }
            }
            if (f.phase === "battle") {
                const previous = this.boss.strike
                ;(this.group.rotation.carrier.control as AdventureBoss | undefined)?.tick(delta)
                // Species warnings appear and vanish in the creatures' own update: compare with
                // the warning the formation last received, not with a read taken this tick.
                if (this.deliver() || previous !== this.boss.strike) this.sync()
                if(!this.party.people.some(p=>p.unit.active)&&this.party.people.some(p=>p.unit.adventureCombat?.revival))return
                const result = f.resolve(this.party.people.some((p) => p.unit.active), this.group.alive())
                if (result) {
                    this.boss.strike = undefined
                    this.silence()
                    if (result === "lost") this.sync()
                }
                if (result === "won") {
                    this.group.finish()
                    this.gate.activate()
                    this.room(true)
                    this.economy.authority.prize(this.center)
                    for (const ch of this.channels.values()) ch.cancel()
                    this.party.flushExperience()
                    for(const p of this.party.people)p.unit.army?.finish()
                    for(const n of this.party.npc.values())n.unit.army?.finish()
                    for (const p of this.party.humans) this.raise(p.unit, 1)
                    for (const n of this.party.npc.values()) this.raise(n.unit, 1)
                    this.warning = `Vitória! +30 ouro · Nível ${this.party.experience.progress.level} · Escadaria ao norte`
                    this.economy.changed()
                    this.game.audioDirector?.progression.victory(true)
                    this.sync(undefined, undefined, false, "won")
                }
            }
            if (now >= this.next) {
                this.next = now + 90
                this.sync()
            }
        }
        const g = this.markers.clear(),
            s = this.economy.authority ? this.boss.strike : this.view?.strike
        if (s) drawStrike(g, s)
        if (f.phase === 'battle') this.effects.tick(delta,s,this.economy.authority ? this.boss.sequence : this.view?.sequence ?? 0)
        else if (f.phase === 'lost') this.effects.finish()
        else this.effects.clear()
        {
            for(const enemy of this.game.enemyTeam.getChildren(true)){
                const warning=enemy.control?.warning
                if(!enemy.active||!enemy.visible||!warning)continue
                if (warning.dragonArt) {
                    const sequence = warning.commonSequence ?? 0
                    // An older fast frame can arrive after the reliable impact.
                    if (sequence <= (this.commonResolved.get(enemy) ?? 0)) continue
                    const entry = this.commonEffect(enemy, sequence)
                    entry.sequence = sequence
                    entry.warning = warning
                }
                drawStrike(g,warning)
            }
            for(const [unit,entry] of this.commonEffects){
                const visible=unit.active && unit.visible && !unit.frozen && (f.phase==='battle'||f.phase==='explore')
                const warning=visible && unit.control?.warning === entry.warning ? entry.warning : undefined
                if(!visible || (!warning && !entry.fx.presenting)){
                    entry.fx.destroy()
                    this.commonEffects.delete(unit)
                } else entry.fx.tick(delta,warning,entry.sequence)
            }
            for(const u of this.game.playerTeam.getChildren())if(u.active&&(u.rooted||u.webbed))g.lineStyle(3,u.rooted?0xc8ea63:0xeabfff).strokeEllipse(u.x,u.y+12,45,16)
        }
        for (const p of this.party.people)
            if (!p.unit.active && this.present(p))
                g.lineStyle(4, 0x5dffbc)
                    .lineBetween(p.unit.x - 9, p.unit.y, p.unit.x + 9, p.unit.y)
                    .lineBetween(p.unit.x, p.unit.y - 9, p.unit.x, p.unit.y + 9)
    }
    sync(to?: string, impact?: Strike, full=false, transition?: ExpeditionView["transition"]) {
        const f = this.flow,
            s = this.boss.strike,
            revivals = this.channels.size ? Array.from(this.channels.values(), ch => ({
                from: ch.from.seat, to: ch.to.seat, progress: Math.floor((this.game.combatClock.nowMs - ch.start) / 30),
            })) : undefined
        const pool = this.group.vitality()
        const view: ExpeditionView = {
            carrier:this.group.rotation.carrier?.id??"king",
            title: this.plan.title,
            bossesDefeated: this.bossesDefeated,
            phase: f.phase,
            revision: f.revision,
            ready: f.vote?.ready.slice(),
            names: f.vote?.all.map((id) => this.party.people.find((p) => p.encounter.playerId === id)!.pilot),
            warning: this.saveError||this.warning,
            warned: this.warned,
            hp: Math.ceil(pool.health),
            max: Math.ceil(pool.max),
            rage: this.boss.enraged,
            attack: s?.name,
            bossDamage: this.group.rotation.damage,
            strike: s,
            revivals,
            progress: this.revivalProgress(revivals),
            sequence: this.boss.sequence,
            floor: this.config.floor,
            preview: this.preview,
        }
        if(full){
            this.session?.send("expedition",{...view,full:true,transition,sentAt:performance.now()},false,to)
            return
        }
        if (impact) {
            this.session?.send('expedition',{...view,impact,sentAt:performance.now()},false)
            return
        }
        const key = JSON.stringify(view)
        if (!transition && !to && key === this.last) return
        if (!to) {
            this.view = view
            this.last = key
        }
        this.session?.send("expedition", {...view, ...(transition && {transition}), ...(s && {sentAt:performance.now()})}, false, to)
    }
    private revivalProgress(revivals: ExpeditionView['revivals']) {
        if (!revivals?.length) return
        const seat = this.economy.local.seat
        return (revivals.find(ch => ch.from === seat || ch.to === seat) ?? revivals[0]).progress
    }
    apply(data: unknown) {
        const v = data as ExpeditionView
        if (!v || !Number.isSafeInteger(v.revision) || v.revision < this.flow.revision) return
        if (v.floor !== undefined && v.floor !== this.config.floor) return
        const sequence = v.sequence ?? 0
        if (sequence < (this.view?.sequence ?? 0) || (v.strike && sequence <= this.resolved)) return
        if(v.strike && this.session){
            const clock=this.game.combatClock
            this.replicaDue=clock.nowMs+v.strike.remaining-this.session.hostAge(v.sentAt)*clock.speed
        }
        if(v.full){
            const sameEncounter=(v.phase==="battle" || v.phase==="won") &&
                v.phase===this.flow.phase && v.revision===this.flow.revision
            if(!sameEncounter) this.game.audioDirector?.adventureMusic?.reset()
            this.sound.restore()
            this.restored=sequence
            this.heardRage=v.rage
        }
        if (!v.strike) {
            if (v.impact && sequence > this.resolved && v.phase === 'battle'){
                const actor=this.soundActor()
                if(!v.full && actor && v.floor===this.config.floor && v.carrier===actor.id)
                    this.sound.resolve(actor,this.plan.attacks[v.impact.kind],v.impact,sequence,this.session?.hostAge(v.sentAt))
                this.effects.resolve(v.impact,sequence)
            } else this.sound.cancel()
            this.resolved = sequence
        }
        const audio = this.game.audioDirector?.progression
        if(v.full)this.destination=undefined
        if(!v.full && v.transition==="descend" && v.phase==="loading" && this.flow.phase==="won" && v.floor===this.config.floor)
            this.destination=this.config.floor+1
        if (v.transition === "restore") {
            this.game.audioDirector?.resetProgression()
            if (v.phase === "won") this.game.audioDirector?.suppressedResult("restore")
        } else if (v.floor === this.config.floor && v.transition === "won" && v.phase === "won" &&
            this.flow.phase === "won" && v.revision === this.flow.revision) {
            this.game.audioDirector?.suppressedResult("repeat")
        } else if (v.floor === this.config.floor && v.revision > this.flow.revision && v.phase === v.transition) {
            if (v.phase === "battle" && this.flow.phase === "explore") audio?.start(v.revision)
            if (v.phase === "won" && this.flow.phase === "battle") audio?.victory(true)
        }
        if (v.phase === "won" && this.flow.phase !== "won") this.room(true)
        this.flow.phase = v.phase
        this.flow.revision = v.revision
        if (!Array.isArray(v.revivals)) v.revivals = undefined
        v.progress = this.revivalProgress(v.revivals)
        this.view = v
        if (v.phase === 'lost') {
            this.markers.clear()
            this.effects.finish()
        }
        // A lineage's pool is the sum of its halves; each body keeps its own bar from the frame.
        if (this.plan.monster !== 'slime') this.king.maxHealth = v.max
        if (v.rage) for (const u of this.game.enemyTeam.getChildren()) if (u === this.king || u.id.startsWith('king:')) u.setTint(0x72faff)
    }
    /** The kill that ends the encounter (the last body of the lineage), never a half or a summon. */
    finalBoss(u: Creature) {
        return this.group.final(u)
    }
    /** The rotation strike or, between strikes, a species warning of the lineage. */
    private get danger() {
        const warned = (u: Creature) => u.active && u.control?.warning
        return this.boss.strike ?? (this.group.lineage.find(warned) ?? this.group.minions.find(warned))?.control?.warning
    }
    private readonly relay = new AdventureWarningRelay((strike) => this.party.warn(strike))
    private silence() {
        this.relay.silence()
    }
    /** Hands the current danger to the formation's evasion when it changed; true if it did. */
    private deliver(force = false) {
        return this.relay.deliver(this.danger, force)
    }
    defeat() {
        this.nativeAudio.clear()
        this.sound.suspend()
        this.sound.cancel()
        this.flow.resolve(false, this.group.alive())
        for (const ch of this.channels.values()) ch.cancel()
        this.boss.strike = undefined
        this.silence()
        this.markers.clear()
        this.effects.finish()
        if (this.economy.authority) this.sync()
        if (this.economy.authority && this.roster.saved) {
            try {
                new AdventurePersistence(ItemRegistry).write(this.roster.saved)
                this.roster.saved = undefined
            } catch {
                this.warning = "Não foi possível invalidar o checkpoint."
            }
        }
    }
    dispose() {
        for(const entry of this.breaths)entry.life.dispose()
        this.nativeAudio.clear()
        this.sound.suspend()
        this.sound.cancel()
        this.disposed = true
        this.boss.strike = undefined
        this.silence()
        EventBus.off("expedition-action", this.action)
        for (const c of this.channels.values()) c.cancel()
        this.art.destroy()
        for(const entry of this.commonEffects.values())entry.fx.destroy()
        this.commonEffects.clear()
        this.commonResolved.clear()
        this.pendingImpacts.clear()
        this.game.events.off('common-impact', this.commonImpact)
        this.effects.destroy()
        this.markers.destroy()
    }
}
