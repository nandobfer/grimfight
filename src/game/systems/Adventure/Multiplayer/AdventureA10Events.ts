import type { Creature } from "../../../creature/Creature"
import {abilityCasters} from "../../../creature/components/AbilityCaster"
import type { Neryssa } from "../../../creature/classes/Neryssa"
import type { Remulo } from "../../../creature/classes/Remulo"
import { LifeTideFx } from "../../../fx/LifeTideFx"
import type { Game } from "../../../scenes/Game"
import { DranhoArcaneChannelFx } from "../../../fx/DranhoArcaneChannelFx"
import { SilviaChainsFx } from "../../../fx/SilviaChainsFx"
import type { Dranho } from "../../../creature/classes/Dranho"
import type { Silvia } from "../../../creature/classes/Silvia"
import type { Point } from "../AdventureTypes"
import type { Chichi } from "../../../creature/classes/Chichi"
import { RenewingMistChannel } from "../../../fx/RenewingMistChannel"
import type { SkeletonCryomancer } from "../../../creature/monsters/SkeletonCryomancer"
import { drawStrike } from "../../MonsterAttacks/StrikeEffects"
import type { Strike } from "../../MonsterAttacks/StrikeGeometry"

import {monsterNames} from '../../../creature/monsters/MonsterRoster'
import {peerCrownSize,shadowFxAt,shadowMark} from '../../../fx/SerginhoFx'
type Minion = {
    shadow?:{id:string;quality:string;boss:boolean;returnCast?:number;returnPoint?:{x:number;y:number;depth:number}}
    tint?:number
    id: string
    owner: number
    target: number
    name: string
    texture: string
    frame: string
    x: number
    y: number
    scale: number
    alpha: number
    depth: number
    hp: number
    max: number
    mana: number
    energy?: number
    resource?: { type: "energy" | "rage"; value: number; max: number }
    mist?: number | string
    /** Warning of a summoned Cryomancer's Nevasca, drawn as the host draws it. */
    warning?: Strike
}

const WARNING_DEPTH = 11600

const validWarning = (w: Strike | undefined): w is Strike =>
    !!w &&
    w.shape === "circles" &&
    Array.isArray(w.points) &&
    w.points.length === 1 &&
    [w.points[0]?.x, w.points[0]?.y, w.radius, w.duration, w.remaining].every(Number.isFinite) &&
    w.radius > 0 &&
    w.remaining > 0 &&
    w.remaining <= w.duration
type Beam = { owner: number; target: number; sources: number[] }
type Strand = { start: Point; lateralOffset: number; progress: number }
type Chain = { id: string; depth: number; left: Strand; right: Strand; end: Point; pull?: number }
type TideFrame = Point & {owner:number; id:number; angle:number; offensive:boolean;slot?:number}
type Absorbed = {id:string; owner:number; shadow:string; cast:number; x:number; y:number; depth:number}
type Transformation = {owner:number;cast:number;visualOnly?:{x:number;y:number;depth:number}}
type Effects = { minions: Minion[]; beams: Beam[]; chains: Chain[]; tides?:TideFrame[]; absorbed?:Absorbed[]; transformations?:Transformation[]; crowns?:[number,number][] }

/** Only presentation objects live on the peer. No secondary combat groups or physics. */
export class AdventureA10Events {
    private removed = new Map<string,{owner:number; visible:boolean; expires:number}>()
    summonAudible(id:string,owner:number,terminal:boolean,recent:boolean,removedOnly=false){
        const entry=this.minions.get(id)
        if(entry) return !removedOnly && (!terminal || recent) && entry.unit.owner===owner && entry.sprite.visible && entry.sprite.active
        if(!terminal) return false
        // A later snapshot can remove a visible summon even if the death frame was lost.
        const previous=this.removed.get(id)
        // A summon may be born and die between two state packets. In that case
        // the authoritative self-death event is its only presentation record.
        return previous ? previous.owner===owner && previous.visible && previous.expires>performance.now() : !removedOnly && recent
    }
    resetSummonAudio(){
        this.removed.clear()
    }
    readonly minions = new Map<
        string,
        { unit: Minion; sprite: Phaser.GameObjects.Sprite; bar: Phaser.GameObjects.Rectangle; resourceBar?: Phaser.GameObjects.Rectangle; ring?: Phaser.GameObjects.Graphics; mark?:Phaser.GameObjects.Text }
    >()
    private beams = new Map<number, { fx: DranhoArcaneChannelFx; sources: Creature[] }>()
    private mists = new Map<string, RenewingMistChannel>()
    private chains = new Map<string, { fx: SilviaChainsFx; strands: Strand[] }>()
    private waves=new Map<string,LifeTideFx>()
    private absorbed=new Map<string,Absorbed>()
    private returned=new WeakMap<Creature,{cast:number;shadows:Set<string>}>()
    private presented=new WeakMap<Creature,{cast:number; shadows:Set<string>}>()
    constructor(
        private game: Game,
        private actors: Creature[],
        private seesTide?: (point: Point) => boolean,
    ) {}
    capture(): Effects {
        const tides:TideFrame[]=[]
        const minions: Minion[] = [],
            beams: Beam[] = [],
            chains: Chain[] = []
        const absorbed:Absorbed[]=[]
        const transformations:Transformation[]=[]
        const crowns:[number,number][]=[]
        for (const u of this.game.playerTeam.minions.getChildren()) {
            if(u.royalShadow?.suspension && u.master?.visible && u.royalShadow.owner.army.form.bonus){
                const {x,y}=u.royalShadow.suspension
                absorbed.push({id:u.id,owner:this.actors.indexOf(u.master),shadow:u.royalShadow.data.id,
                    cast:u.royalShadow.owner.army.form.occurrence,x,y,depth:u.depth})
            }
            if(!u.active)continue
            if (!u.master || !u.visible) continue
            const mist = u.name === "chichi" ? (u as Chichi).soothingMist?.target as Creature | undefined : undefined
            const warning = u.name === "skeleton_cryomancer" ? (u as SkeletonCryomancer).blizzard.warning : undefined
            minions.push({
                mist: mist?.master ? mist.id : mist && this.actors.indexOf(mist),
                id: u.id,
                shadow:u.royalShadow?{id:u.royalShadow.data.id,quality:u.royalShadow.data.quality,boss:u.royalShadow.data.boss,
                    returnCast:u.royalShadow.returnEffect?.cast,returnPoint:u.royalShadow.returnEffect}:undefined,
                tint:u.master.name==="silvano"||u.royalShadow?u.tintTopLeft:undefined,
                name: u.name,
                owner: this.actors.indexOf(abilityCasters.get(u.master)??u.master),
                target: u.target ? this.actors.indexOf(u.target) : -1,
                texture: u.texture.key,
                frame: u.frame.name,
                x: u.x,
                y: u.y,
                scale: u.scale,
                alpha: u.alpha,
                depth: u.depth,
                hp: u.health,
                max: u.maxHealth,
                mana: u.mana,
                energy: u.name === "pastor_raven" ? u.energy : undefined,
                resource: u.master.name === "silvano" && u.resourceType !== "mana"
                    ? { type: u.resourceType, value: u.getCurrentResourceValue(), max: u.getCurrentResourceMax() }
                    : undefined,
                warning: warning && structuredClone(warning),
            })
        }
        this.actors.forEach((u, owner) => {
            if(u.name==="remulo"&&u.visible)for(const {actor,name,slot} of (u as Remulo).visibleReplays()){
                if(name==="silvia")for(const chain of (actor as Silvia).visualChains())
                    chains.push({...chain,id:`${owner}:${slot}:${chain.id}`})
                if(name==="neryssa")for(const {state,offensive,target} of (actor as Neryssa).currents){
                    if(!(this.seesTide?.(state)??target?.visible))continue
                    const {x,y,angle,id}=state
                    tides.push({owner,slot,id,x,y,angle,offensive})
                }
            }
            const form=u.army?.form
            if(u.army&&u.visible&&u.active&&!form?.bonus&&u.army.field.size)crowns.push([owner,u.army.field.size])
            if(form?.bonus&&u.visible){
                transformations.push({owner,cast:form.occurrence})
            }else if(form?.visual&&!form.bonus){
                const {cast,target,sources}=form.visual
                transformations.push({owner,cast,visualOnly:target})
                for(const source of sources)absorbed.push({...source,owner,cast})
            }
            if (u.name === 'neryssa') {
                for (const {state,offensive,target} of (u as Neryssa).currents) {
                    if (!(this.seesTide?.(state) ?? target?.visible)) continue
                    const {x,y,angle,id} = state
                    tides.push({owner,id,x,y,angle,offensive})
                }
            }
            if (u.name === "dranho" && (u as Dranho).channel.target && u.target) {
                const sources = this.game.playerTeam
                    .getChildren(false, true)
                    .filter((a) => a !== u && u.control?.local?.(a))
                    .map((a) => this.actors.indexOf(a))
                beams.push({ owner, target: this.actors.indexOf(u.target), sources })
            }
            if (u.name === "silvia") for (const chain of (u as Silvia).visualChains()) chains.push({ ...chain, id: `${owner}:${chain.id}` })
        })
        return { minions, beams, chains, tides, absorbed, transformations, crowns }
    }
    apply(state: Effects, sync=false) {
        if (!state || !Array.isArray(state.minions) || !Array.isArray(state.beams) || !Array.isArray(state.chains)) return
        if(sync)this.returned=new WeakMap()
        for(const u of this.actors)if(u?.army)peerCrownSize.delete(u)
        if(Array.isArray(state.crowns))for(const row of state.crowns){
            if(!Array.isArray(row)||!Number.isSafeInteger(row[0])||!Number.isSafeInteger(row[1])||row[1]<=0)continue
            const u=this.actors[row[0]]
            if(u?.name==='serginho'&&u.active&&u.visible)peerCrownSize.set(u,row[1])
        }
        // A fast frame can be the first sight of a shadow. Remember the cast across visibility gaps.
        const absorbed=new Map<string,Absorbed>()
        const casts=new Map<number,{target:Pick<Creature,'x'|'y'|'depth'|'visible'>;visualOnly:boolean;fresh:boolean}>()
        if(Array.isArray(state.transformations))for(const a of state.transformations){
            if(!a||!Number.isSafeInteger(a.owner)||casts.has(a.owner)||!Number.isSafeInteger(a.cast)||a.cast<=0)continue
            const owner=this.actors[a.owner]
            const point=a.visualOnly
            if(point!==undefined&&(!point||![point.x,point.y,point.depth].every(Number.isFinite)))continue
            if(owner?.name!=='serginho'||(!owner.visible&&(!point||owner.active)))continue
            const target=point?{...point,visible:true}:owner
            const seen=this.presented.get(owner)
            if(seen&&seen.cast>a.cast)continue
            const fresh=seen?.cast!==a.cast
            if(fresh)this.presented.set(owner,{cast:a.cast,shadows:new Set()})
            casts.set(a.owner,{target,visualOnly:!!point,fresh})
        }
        if(Array.isArray(state.absorbed))for(const a of state.absorbed){
            if(!a||!/^summon:\d+$/.test(a.id)||!Number.isFinite(a.x)||!Number.isFinite(a.y)||
                !Number.isFinite(a.depth)||typeof a.shadow!=='string'||!a.shadow||absorbed.has(a.id))continue
            const cast=casts.get(a.owner)
            if(!cast)continue
            const seen=this.presented.get(this.actors[a.owner])
            if(!seen||seen.cast!==a.cast)continue
            const prior=this.minions.get(a.id)
            if(prior&&(prior.unit.owner!==a.owner||prior.unit.shadow?.id!==a.shadow))continue
            if(!cast.visualOnly)absorbed.set(a.id,a)
            if(!sync&&!seen.shadows.has(a.shadow))shadowFxAt(this.game,{...a,visible:true},'absorb',cast.target)
            seen.shadows.add(a.shadow)
        }
        if(!sync)for(const {target,fresh} of casts.values())if(fresh)shadowFxAt(this.game,target,'transform')
        const live = new Set<string>()
        if(Array.isArray(state.tides))for(const t of state.tides){
            if(!t || !(this.actors[t.owner]?.name==='neryssa'||(this.actors[t.owner]?.name==="remulo"&&Number.isSafeInteger(t.slot)))||!Number.isSafeInteger(t.id)||
                ![t.x,t.y,t.angle].every(Number.isFinite)||typeof t.offensive!=='boolean')continue
            const key=`${t.owner}:${t.slot??""}:${t.id}`
            live.add(key)
            const fx=this.waves.get(key)??new LifeTideFx(this.game)
            this.waves.set(key,fx)
            fx.draw(t)
        }
        for(const [key,fx] of this.waves)if(!live.has(key)){fx.destroy();this.waves.delete(key)}
        live.clear()
        const now=performance.now()
        for(const [id,entry] of this.removed) if(entry.expires<=now) this.removed.delete(id)
        for (const m of state.minions) {
            if (
                !m ||
                absorbed.has(m.id) ||
                !/^summon:\d+$/.test(m.id) ||
                !Number.isSafeInteger(m.owner)||!this.actors[m.owner] ||
                (m.shadow&&(this.actors[m.owner].name!=="serginho"||typeof m.shadow.id!=="string"||!m.shadow.id||
                    !monsterNames.some(n=>n===m.name)||!["Comum","Elite","Soberana"].includes(m.shadow.quality)||
                    typeof m.shadow.boss!=="boolean"||(m.shadow.boss&&m.shadow.quality!=="Soberana"))) ||
                ![m.x, m.y, m.scale, m.alpha, m.depth, m.hp, m.max, m.mana].every(Number.isFinite) ||
                (m.energy !== undefined && (!Number.isFinite(m.energy) || m.energy < 0)) ||
                m.max <= 0 ||
                !this.game.textures.exists(m.texture) ||
                !this.game.textures.get(m.texture).has(m.frame)
            )
                continue
            const previous=this.minions.get(m.id)?.unit
            if(previous?.shadow&&(previous.owner!==m.owner||previous.shadow.id!==m.shadow?.id||previous.name!==m.name||
                previous.shadow.quality!==m.shadow.quality||previous.shadow.boss!==m.shadow.boss))continue
            const entry = this.minions.get(m.id) ?? {
                sprite: this.game.add.sprite(m.x, m.y, m.texture, m.frame),
                bar: this.game.add.rectangle(0, 0, 32, 3, 0x56d082).setOrigin(0, 0),
                unit: m,
            }
            if(entry.unit.texture!==m.texture)entry.sprite.setTexture(m.texture,m.frame)
            entry.unit = m
            if(m.shadow&&this.game.textures.exists('fx-serginho-mark')){
                entry.mark??=shadowMark(this.game,m.shadow)
                entry.mark.setPosition(m.x,m.y+5).setDepth(m.depth+2)
            }
            entry.sprite.setPosition(m.x, m.y).setFrame(m.frame).setScale(m.scale).setDepth(m.depth).setAlpha(m.alpha)
            const suspended=this.absorbed.get(m.id)
            // The return clip can be the first frame received, or already over after a lost frame.
            const cast=m.shadow?.returnCast??(suspended?.owner===m.owner&&suspended.shadow===m.shadow?.id?suspended.cast:undefined)
            if(m.shadow&&cast!==undefined&&Number.isSafeInteger(cast)&&cast>0){
                const owner=this.actors[m.owner]
                let seen=this.returned.get(owner)
                if(!seen||seen.cast<cast){
                    seen={cast,shadows:new Set()}
                    this.returned.set(owner,seen)
                }
                if(seen.cast===cast&&!seen.shadows.has(m.shadow.id)){
                    seen.shadows.add(m.shadow.id)
                    const point=m.shadow.returnPoint
                    if(!sync)shadowFxAt(this.game,point&&[point.x,point.y,point.depth].every(Number.isFinite)
                        ?{...point,visible:entry.sprite.visible}:entry.sprite,'return')
                }
            }
            if(m.shadow||this.actors[m.owner].name==="silvano")entry.sprite.setTint(m.tint??0xffffff)
            else if (m.name !== "chichi") entry.sprite.setTint(0x6645aa)
            if (validWarning(m.warning)) {
                entry.ring ??= this.game.add.graphics().setDepth(WARNING_DEPTH)
                entry.ring.clear()
                drawStrike(entry.ring, m.warning)
            } else {
                entry.ring?.destroy()
                entry.ring = undefined
            }
            entry.bar
                .setPosition(m.x - 16, m.y - 46 * m.scale)
                .setScale(Math.min(1, Math.max(0, m.hp / m.max)), 1)
                .setDepth(m.depth + 10000)
            const r = m.resource
            if (this.actors[m.owner].name === "silvano" && r && (r.type === "rage" || r.type === "energy") &&
                Number.isFinite(r.value) && Number.isFinite(r.max) && r.max > 0) {
                entry.resourceBar ??= this.game.add.rectangle(0, 0, 32, 2).setOrigin(0, 0)
                entry.resourceBar.setFillStyle(r.type === "rage" ? 0xe54832 : 0xffd43b)
                    .setPosition(m.x - 16, m.y - 46 * m.scale + 3)
                    .setScale(Math.min(1, Math.max(0, r.value / r.max)), 1)
                    .setDepth(m.depth + 10000)
            } else {
                entry.resourceBar?.destroy()
                entry.resourceBar = undefined
            }
            this.minions.set(m.id, entry)
            this.removed.delete(m.id)
            live.add(m.id)
        }
        for (const [id, m] of this.minions)
            if (!live.has(id)) {
                this.removed.set(id,{owner:m.unit.owner,visible:m.sprite.active && m.sprite.visible,expires:now+200})
                m.sprite.destroy()
                m.mark?.destroy()
                m.bar.destroy()
                m.resourceBar?.destroy()
                m.ring?.destroy()
                this.minions.delete(id)
            }
        this.absorbed=absorbed
        // A clone may heal another summon later in the same snapshot.
        for (const [id, beam] of this.mists) if (!live.has(id)) {
            beam.destroy()
            this.mists.delete(id)
        }
        for (const [id, { unit, sprite }] of this.minions) {
            if (unit.name !== "chichi") continue
            const ref = unit.mist
            const target = typeof ref === "string" ? this.minions.get(ref)?.sprite :
                typeof ref === "number" && Number.isInteger(ref) ? this.actors[ref] : undefined
            const old = this.mists.get(id)
            if (old?.active && target?.active && old.target === target) continue
            old?.destroy()
            this.mists.delete(id)
            if (target?.active && target !== sprite) {
                const beam = new RenewingMistChannel(target, sprite)
                this.game.perRoundFx.add(beam)
                this.mists.set(id, beam)
            }
        }
        for (const [owner, b] of this.beams)
            if (!state.beams.some((v) => v?.owner === owner && this.actors[v.target] === b.fx.target)) {
                b.fx.destroy()
                this.beams.delete(owner)
            }
        for (const b of state.beams) {
            if (!b || !Array.isArray(b.sources)) continue
            const caster = this.actors[b.owner],
                target = this.actors[b.target]
            if (caster?.name !== "dranho" || !target) continue
            let entry = this.beams.get(b.owner)
            if (!entry || entry.fx.released) {
                const sources: Creature[] = []
                entry = {
                    sources,
                    fx: new DranhoArcaneChannelFx(
                        caster,
                        target,
                        (n) => sources.slice(0, n),
                        () => {},
                        true,
                    ),
                }
                this.beams.set(b.owner, entry)
            }
            entry.sources.splice(0, entry.sources.length, ...b.sources.map((i) => this.actors[i]).filter(Boolean))
            entry.fx.time = this.game.combatClock.nowMs
        }
        for (const [id, c] of this.chains)
            if (!state.chains.some((v) => v?.id === id)) {
                c.fx.destroy()
                this.chains.delete(id)
            }
        for (const c of state.chains) {
            if (
                !c?.left?.start ||
                !c.right?.start ||
                !c.end ||
                ![
                    c.depth,
                    c.end.x,
                    c.end.y,
                    c.pull ?? 0,
                    ...[c.left, c.right].flatMap((v) => [v.start.x, v.start.y, v.progress, v.lateralOffset]),
                ].every(Number.isFinite)
            )
                continue
            const strands = [c.left, c.right]
            const entry = this.chains.get(c.id) ?? { strands, fx: new SilviaChainsFx(this.game, c.depth, strands, c.end) }
            this.chains.set(c.id, entry)
            strands.forEach((v, i) => Object.assign(entry.strands[i], v))
            if (c.pull === undefined) entry.fx.flight(c.end)
            else entry.fx.pull(c.left.start, c.right.start, c.end, c.pull)
        }
    }
    dispose() {
        this.apply({ minions: [], beams: [], chains: [] })
        this.resetSummonAudio()
    }
}
