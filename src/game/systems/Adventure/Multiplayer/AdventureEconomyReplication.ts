import { Abel } from "../../../creature/classes/Abel"
import type { Game } from "../../../scenes/Game"
import { AdventureHealthPotion } from "../Economy/AdventureHealthPotion"
import { prizes } from "../../Audio/ArcaneAudioCatalog"
import { resolution } from "../../Audio/ArcaneAudio"
import { raised } from "../../Audio/ProgressionAudio"
import {training} from '../AdventureTypes'
import type {Character} from '../../../creature/character/Character'
import type { Creature } from "../../../creature/Creature"
import { ItemRegistry } from "../../Items/ItemRegistry"
import { EventBus } from "../../../tools/EventBus"
import { Lifetime } from "../../../tools/Lifetime"
import { AdventureEconomy, type Market, type Panel, type Action, requestValid, isTrade } from "../Economy/AdventureEconomy"
import { AdventureEquipment, heroProgress, preview, stats, statKeys, type Progress, type Stats } from "../Economy/AdventureEquipment"
import { AdventureLoot, type Source } from "../Economy/AdventureLoot"
import type { Copy, Wallet } from "../Economy/AdventureInventory"
import type { DungeonVisibility } from "../Dungeon/DungeonVisibility"
import type { Config } from "../Dungeon/DungeonGenerator"
import { economyLayout } from "../Dungeon/DungeonEconomyLayout"
import { DungeonEconomyVisuals, DungeonObject } from "../Dungeon/DungeonEconomyVisuals"
import type { Participant } from "./AdventureReplication"
import type { AdventureSession } from "./AdventureSession"
import type { Interactive } from "../AdventureInteraction"
import type { Point } from "../AdventureTypes"

import type { AdventureParty, Formation } from "../Party/AdventureParty"
import type { Receipt } from "../Economy/AdventureEconomy"
import { AdventureCompanionEquipment } from "../Economy/AdventureCompanionEquipment"
import { potionTarget } from "../Economy/AdventureItemTargets"
import { characterChanged, characterDetails, type Details } from "../AdventureCharacterPresentation"
type Snapshot = Receipt & {
    floor?: number
    details: Details
    companions: Record<string, { equipped: Copy[]; temporary: Copy[]; stats: Stats; hits: Progress; details: Details }>
    formation?: Formation
    wallet: Wallet
    market: Market
    revision: number
    seq: number
    epoch: number
    panel: Panel
    temporary: Copy[]
    hits: Progress
    stats: Stats
    message?: string
    full?: boolean
}
export type EconomyView = Snapshot & {
    arrival?: (arrived: boolean) => void
    compare: (item: Copy, npc?: string) => ReturnType<typeof preview>
    targetAt: (x: number, y: number, id?: string) => ReturnType<typeof potionTarget>
}
type Request = { floor: number; seq: number; action: Action }

function goldReceipt(s:Receipt){
    return (typeof s.share === "number" && s.share > 0) || s.pooled === true
}
export function collectedGold(s: Receipt & {full?: boolean; revision: number}, previous?: number) {
    return !s.full && previous !== undefined && s.revision > previous && goldReceipt(s)
}

/** Only a live insertion, after world.sync, can announce a Destiny reward. */
export function presentDestiny(game:Game,objects:ReadonlyMap<string,DungeonObject>,s:Pick<Snapshot,"destiny"|"market"|"revision"|"full">,old?:Pick<Snapshot,"market"|"revision">){
    const reward=s.destiny
    if(!reward || s.full || !old || s.revision<=old.revision || old.market.ground.some(d=>d.id===reward.drop)) return
    const drop=s.market.ground.find(d=>d.id===reward.drop)
    if(drop?.kind!=="item" || !Object.prototype.hasOwnProperty.call(prizes,reward.tier)) return
    const point={x:drop.x,y:drop.y}
    if(!Number.isFinite(point.x) || !Number.isFinite(point.y)) return
    const object=objects.get(drop.id)
    if(!object) return
    object.onPlacement=()=>{
        const result=resolution(prizes[reward.tier])
        game.audioDirector?.play(result.key,point,undefined,false,{occurrence:result.occurrence,resolution:result,
            valid:()=>objects.get(drop.id)===object})
    }
}

export class AdventureEconomyReplication {
    expedition?: import("../Expedition/ExpeditionRuntime").ExpeditionRuntime
    formation?: AdventureParty
    changed(close = false,receipt?:Receipt) {
        const a = this.authority!
        if (close) for (const [id, panel] of a.panels) if (panel === "recruit") a.panels.delete(id)
        a.revision++
        this.broadcast(undefined,undefined,receipt)
    }
    readonly world: DungeonEconomyVisuals
    readonly layout:ReturnType<typeof economyLayout>
    readonly local: Participant
    readonly authority?: AdventureEconomy
    readonly gear: AdventureEquipment
    private lifetime = new Lifetime()
    private sources = new Map<Creature, { source: Source; id: string }>()
    private counter = 0
    private trades?: Map<number, Request>
    private get trading() { return this.trades ??= new Map<number, Request>() }
    get commerce() { return this.game.audioDirector?.commerce }
    get nextSequence() {
        return this.counter + 1
    }
    private sent = new Map<string, Snapshot>()
    private current?: Snapshot
    get shopping() { return this.current?.panel==="shop" }
    private interval = 0
    private pending = false
    get debugging() {
        return this.current?.panel === "debug"
    }
    get blocked() {
        return this.pending || this.local.controller.browsing
    }
    constructor(
        private game: Game,
        private party: Participant[],
        private sight: DungeonVisibility,
        private config: Config,
        private clear: () => void,
        private session?: AdventureSession,
        readonly roster?: import("../Expedition/AdventurePersistence").AdventureRoster,
    ) {
        this.local = party.find((p) => p.encounter.playerId === (session?.id ?? "local"))!
        const layout = this.layout = roster?.saved?.floor?.layout ?? session?.lobby.materialized?.layout ?? economyLayout(sight.geo.map, config),
            loot = new AdventureLoot(config, ItemRegistry)
        this.world = new DungeonEconomyVisuals(game, sight, layout, (id) => this.submit({ op: "use", id }))
        this.gear = new AdventureEquipment(loot, roster?.saved?.spent, (id) => {
            try {
                if(!roster?.saved?.floor)roster?.consume(id, ItemRegistry)
            } catch {
                this.saveWarning = "Falha ao registrar consumo no checkpoint. Confira o espaço e as outras abas."
            }
        })
        if (!session || session.host) {
            this.authority = new AdventureEconomy(
                loot,
                new Map(layout.chests.map((c) => [c.id, c.source])),
                party.map((p) => p.encounter.playerId),
                roster && {
                    version: 1,
                    players: party.map((p) => ({ ...structuredClone(roster.seat(p.seat).wallet), playerId: p.encounter.playerId })),
                },
                roster?.saved?.floor?.economy,
                roster?.saved?.goldRemainder,
            )
            for (const seat of roster?.seats ?? []) this.authority.reserve(seat.wallet)
            for (const p of party) this.gear.sync(p.unit, this.authority.players.get(p.encounter.playerId)!.equipped)
            this.lifetime.on(game.enemyTeam, "died", (u: Creature) => {
                const source = this.sources.get(u)
                // A boss rolls Destiny once, on the lineage's final death (a Slime half may outlive the original).
                if(!u.active&&u.health<=0&&!u.master&&(source?!u.isClone:!!this.expedition?.finalBoss(u))){
                    for(const caster of game.playerTeam.getChildren(false,true)){
                        if(caster.name!=='sorita'||!caster.control?.clearLine(caster,u)||Math.hypot(caster.x-u.x,caster.y-u.y)>training.detection)continue
                        const identity=party.find(p=>p.unit===caster)?.seat??caster.id
                        const result=this.authority!.destiny(`${identity}:${source?.id??'king'}`,()=>(caster as Character).rollDestiny(100),this.access(u))
                        if(result && (!result.item || result.drop))
                            game.events.emit('adventure-result',caster,{kind:'reward',face:result.face,item:result.item})
                        if(result?.drop){
                            this.authority!.revision++
                            this.broadcast(undefined,undefined,{destiny:{drop:result.drop,tier:result.tier}})
                        } else if(result?.item) this.changed()
                    }
                }
                if (source && !u.active && u.health <= 0 && !u.master && !u.isClone) this.formation?.defeated(source.id)
                if (source && this.authority!.reward(source.source, source.id, this.access(u))) this.broadcast()
            })
        }
        this.lifetime.on(EventBus, "adventure-item", this.submit)
        this.lifetime.on(EventBus, "adventure-query", () => this.publish())
    }
    register(u: Creature, id: string, strong: boolean) {
        this.sources.set(u, { id, source: strong ? "strong" : "common" })
    }
    restoreReturns(pending: Copy[], dismissed: Copy[]) {
        this.authority!.restoreReturns(this.local.encounter.playerId, pending, dismissed, this.access(this.local.unit))
    }
    returnEquipment(p: Participant, gear: AdventureCompanionEquipment) {
        const a = this.authority!,
            bag = a.players.get(p.encounter.playerId)!.inventory
        const plan = gear.plan(bag, a.market.ground, this.access(p.unit))
        if (!plan) return false
        a.reserve({ inventory: [], equipped: gear.equipped })
        bag.push(...plan.returned)
        for (const d of plan.drops) if (d.kind === "item") a.dropCopy(d.item, d)
        gear.equipped = []
        return true
    }
    private access(u: Point, key?: string) {
        return {
            position: this.world.objects.get(key ?? "") ?? u,
            near: (id: string) => this.world.nearby(u, id),
            place: this.world.place,
            companion: (id: string) => this.formation?.companion(id)?.gear,
            patient: (id?: string) => (id ? this.formation?.ally(id) : this.party.find((p) => p.unit === u)?.unit),
        }
    }
    private publish(arrival?: EconomyView["arrival"]) {
        const s = this.current
        if (s)
            EventBus.emit("adventure-economy", {
                ...s,
                arrival,
                compare: (item: Copy, id?: string) => {
                    const n = id && this.formation?.companion(id)
                    return n && id
                        ? preview(n.unit, s.companions[id].equipped, item, s.companions[id].hits, this.gear)
                        : preview(this.local.unit, s.wallet.equipped, item, s.hits, this.gear)
                },
                targetAt: (x, y, id) => this.formation && potionTarget(this.game, this.formation, x, y, id),
            } satisfies EconomyView)
    }
    private halt(p: Participant, browsing: boolean) {
        p.controller.browsing = browsing
        p.controller.clearInput()
        p.encounter.command = undefined
        p.unit.stopMoving()
        p.unit.target = undefined
        if (p === this.local) this.clear()
    }
    private merchantVisit?: object
    private feedback(s: Snapshot) {
        const old = this.current
        if (s.full || s.panel !== "shop") this.merchantVisit = undefined
        const request = this.trading.get(s.seq)
        if (s.full || !old) this.trading.clear()
        else for (const seq of this.trading.keys()) if (seq <= s.seq) this.trading.delete(seq)
        if (!old || s.full) return
        const fresh = s.revision > old.revision
        const audio = this.game.audioDirector
        if (fresh && s.panel !== old.panel && (s.panel === "bag" || s.panel === "shop")) {
            if (s.panel === "shop") {
                const visit = this.merchantVisit = {}
                audio?.play("merchant", undefined, undefined, false, { merchantOpen: () => this.merchantVisit === visit })
            }
            audio?.warmPanel?.(["buy", "sell", "equip", "remove", "combine", "refused"])
        }
        const ground = fresh && s.placed ? s.market.ground.find(d => d.id === s.placed) : undefined
        const point = ground?.kind === "item" ? { x: ground.x, y: ground.y } : undefined
        const t = s.trade
        if (!t) {
            if (ground?.kind === "item" && point) this.commerce?.touch("land", ground.item.key, point)
            return
        }
        if (s.seq <= old.seq && t.seq === s.seq) return this.commerce?.duplicate()
        if (!request || t.seq !== request.seq || s.seq !== request.seq) return
        const outcome = t.outcome
        if (outcome === "refused" || outcome === "cancelled") {
            this.commerce?.report(outcome, undefined, undefined, request)
            return
        }
        if (!fresh || !isTrade(outcome) || (outcome !== request.action.op &&
            !(outcome === "combine" && request.action.op === "equip"))) return
        if (outcome === "drop" && !point) return
        if (outcome === "drop") return this.commerce?.report(outcome, point, t.key, request)
        if (outcome === "move") return this.commerce?.report(outcome, undefined, t.key, request, true)
        this.commerce?.report(outcome, undefined, t.key, request)
        const key = t.key
        if (!key) return
        let delivered = false
        return (arrived: boolean) => {
            if (delivered) return
            delivered = true
            if (arrived) this.commerce?.touch("land", key)
        }
    }
    private explore(s:Snapshot,old:Snapshot){
        const audio=this.game.audioDirector?.exploration
        if(!audio)return
        if(s.full)return audio.clear()
        const e=s.exploration
        if(!e && s.share===undefined && s.pooled===undefined)return
        if(s.floor!==this.config.floor)return
        if(s.revision<=old.revision)return
        const confirmed=performance.now()
        const objects=this.world.objects
        if(e?.actor && (!Number.isSafeInteger(e.seq) || !this.party.some(p=>p.encounter.playerId===e.actor)))return
        const local=e?.actor===s.wallet.playerId
        if(local && (e?.seq!==s.seq || s.seq<=old.seq))return
        const priority=local?2:3
        const taken=e?.taken ? old.market.ground.find(d=>d.id===e.taken && !s.market.ground.some(n=>n.id===d.id)):undefined
        if(collectedGold(s,old.revision))audio.collect(taken?.id,"gold",taken?.kind==="gold"?{x:taken.x,y:taken.y}:undefined,priority)
        if(!e)return
        const material=(item:Copy):"Flask"|"Relic"|"Common"|"Rare"=>item.key===AdventureHealthPotion.key?"Flask":
            ItemRegistry.isArtifact(item)?"Relic":ItemRegistry.isComponent(item)?"Common":"Rare"
        if(taken?.kind==="item" && (!local || s.wallet.inventory.some(i=>i.id===taken.item.id && i.key===taken.item.key)))
            audio.collect(taken.id,`take${material(taken.item)}`,{x:taken.x,y:taken.y},priority)
        if(typeof e.patient==="string" && (!local || (e.potion && old.wallet.inventory.some(i=>i.id===e.potion && i.key===AdventureHealthPotion.key)
            && !s.wallet.inventory.some(i=>i.id===e.potion)))){
            const u=this.formation?.ally(e.patient)
            if(u?.active)audio.play("drinkPotion",{x:u.x,y:u.y},{priority:u===this.local.unit?2:priority,valid:()=>u.active})
        }
        if(e.recruit!==undefined && s.formation && old.formation &&
            s.formation.members.some(m=>m.serial===e.recruit) && !old.formation.members.some(m=>m.serial===e.recruit)){
            const u=this.formation?.npc.get(e.recruit)?.unit
            if(u?.active)audio.play("recruitAlly",{x:u.x,y:u.y},{priority:2,valid:()=>u.active})
        }
        const chest=e.chest && s.openedChest && s.market.opened.includes(e.chest) && !old.market.opened.includes(e.chest)
            ? objects.get(e.chest):undefined
        let opening=false
        const ready=()=>!opening
        if(chest?.open)chest.onPlacement=audio.placement(()=>{
            const point={x:chest.x,y:chest.y}
            opening=true
            audio.play("chest",point,{priority,confirmed,settled:()=>{opening=false}})
            if(chest.treasure)audio.play("treasureOpen",point,{delay:55,confirmed,ready})
        })
        if(!Array.isArray(e.drops))return
        for(const d of s.market.ground){
            if(!e.drops.includes(d.id) || d.id===s.placed || d.id===s.destiny?.drop || old.market.ground.some(o=>o.id===d.id))continue
            const object=objects.get(d.id)
            if(!object)continue
            const key=d.kind==="gold"?"Gold":material(d.item)
            const rare=key==="Rare" || key==="Relic"
            object.onLoot=audio.fall(d.id,`fall${key}`,{x:d.x,y:d.y},{
                confirmed,priority:rare?2:3,delay:(chest?90:0)+(rare?0:key==="Gold"?25:45),ready,
            })
        }
    }
    private apply(s: Snapshot) {
        if (!s || s.wallet?.playerId !== this.local.encounter.playerId || !Number.isSafeInteger(s.revision)) return
        if (s.floor !== undefined && s.floor !== this.config.floor) return
        if(this.current && s.revision<=this.current.revision){
            if(!s.full && s.floor!==undefined && (s.exploration || goldReceipt(s)))
                this.game.audioDirector?.exploration?.duplicate()
            if(s.revision<this.current.revision)return
        }
        // A refused formation is never published: the sheet keeps reading the last one the party accepted.
        // The recruitment panel only exists with that formation's offer; without one the host is asked to close it,
        // and the controls stay held until the host confirms.
        let dismiss = false
        if (!this.authority && s.formation && this.formation && !this.formation.apply(s.formation)) {
            s.formation = this.current?.formation
            dismiss = s.panel === "recruit" && !s.formation?.offer
            if (dismiss) s.panel = ""
        }
        if (s.full || this.current?.panel !== s.panel || (this.pending && s.seq >= this.counter)) {
            this.halt(this.local, !!s.panel)
            this.pending = false
        }
        this.local.epoch = s.epoch
        this.counter = Math.max(this.counter, s.seq)
        if (!this.authority) {
            this.world.sync(s.market, s.full)
            const u = this.local.unit
            for (const k of statKeys) {
                // Abel's effective stats and charge arrive together with his health.
                if (u instanceof Abel && (k === "attackDamage" || k === "abilityPower")) continue
                if (k === "attackDamage") u.attributes.damage.reset(s.stats[k])
                else if (k === "abilityPower") u.attributes.power.reset(s.stats[k])
                else u[k] = s.stats[k]
            }
        }
        const previous = this.current?.formation
        const traits=this.game.audioDirector?.traits
        if(traits && s.formation && s.formation!==previous && this.formation){
            const active=this.game.playerTeam.activeTraits
            if(s.full || !previous)traits.baseline(active)
            else if(this.current && s.revision>this.current.revision)traits.commit(active)
        }
        const levels = raised(this.current, s)
        if (levels) this.game.audioDirector?.level(levels)
        if (!s.full && previous && s.formation && s.formation.total > previous.total)
            this.game.events.emit('experience-gained', s.formation.total - previous.total, s.formation.level > previous.level ? s.formation.level : 0)
        const gain = s.wallet.gold - (this.current?.wallet.gold ?? s.wallet.gold)
        if (!s.full && s.share === undefined && gain > 0) s.message = [s.message, `+${gain} ouro`].filter(Boolean).join(" · ")
        if (s.share) s.message = `+${s.share} ouro`
        if (s.pooled) s.message = 'Ouro acumulado para a próxima divisão.'
        if(this.current && Number.isSafeInteger(s.revision))this.explore(s,this.current)
        delete s.exploration
        presentDestiny(this.game,this.world.objects,s,this.current)
        delete s.destiny
        delete s.openedChest
        const arrival = this.feedback(s)
        delete s.trade
        delete s.placed
        this.current = s
        this.publish(typeof arrival === "function" ? arrival : undefined)
        // Queries re-publish state, never transient feedback.
        delete s.purchase
        delete s.share
        delete s.pooled
        delete s.message
        if (dismiss) this.request({ op: "close", id: "" })
    }
    private send(p: Participant, message?: string, full = false, receipt?: Receipt) {
        const a = this.authority!,
            id = p.encounter.playerId,
            wallet = a.players.get(id)
        if (!wallet || (this.session && !this.session.lobby.find(id)?.online)) return
        const panel = a.panels.get(id) ?? ""
        if (!!panel !== p.controller.browsing) {
            p.epoch++
            this.halt(p, !!panel)
        }
        const snapshot: Snapshot = {
            floor: this.config.floor,
            companions: Object.fromEntries(
                Array.from(this.formation?.npc.values() ?? [], ({ unit, gear }) => [
                    unit.id,
                    {
                        equipped: gear.equipped,
                        temporary: this.gear.temporary(gear.equipped),
                        stats: stats(unit),
                        details: characterDetails(unit),
                        hits: {
                            ...Object.fromEntries([...unit.items].map((i) => [i.id, i.expedition?.hits ?? 0])),
                            ...heroProgress(unit),
                            arcanist: unit.adventureCombat?.arcane.bonus ?? 0,
                        },
                    },
                ]),
            ),
            ...receipt,
            formation: this.formation?.snapshot(),
            wallet,
            market: a.market,
            revision: a.revision,
            seq: a.sequences.get(id) ?? 0,
            epoch: p.epoch,
            panel,
            temporary: this.gear.temporary(wallet.equipped),
            stats: stats(p.unit),
            details: characterDetails(p.unit),
            hits: {
                ...Object.fromEntries([...p.unit.items].map((i) => [i.id, i.expedition?.hits ?? 0])),
                ...heroProgress(p.unit),
                arcanist: p.unit.adventureCombat?.arcane.bonus ?? 0,
            },
            message,
            full,
        }
        this.sent.set(id, snapshot)
        if (p === this.local) this.apply(structuredClone(snapshot))
        else this.session?.send("economy-state", snapshot, false, id)
    }
    sync(to?: string) {
        if (this.authority) this.world.sync(this.authority.market, true)
        for (const p of this.party) if (!to || to === p.encounter.playerId) this.send(p, undefined, true)
    }
    private broadcast(actor?: Participant, message?: string, receipt?: Receipt) {
        const drops=this.authority!.takeFalls()
        if(drops.length)receipt={...receipt,exploration:{...receipt?.exploration,drops}}
        const detail=receipt?.exploration
        const exploration=detail?.potion!==undefined ? {patient:detail.patient,...(drops.length && {drops})} : detail
        this.world.sync(this.authority!.market)
        for (const p of this.party)
            this.send(p, p === actor ? message : undefined, false, p === actor ? receipt : { exploration, destiny:receipt?.destiny, placed: receipt?.placed, openedChest:receipt?.openedChest, share: receipt?.share, pooled: receipt?.pooled })
    }
    private execute(p: Participant, r: Request) {
        const a = this.authority!,
            id = p.encounter.playerId,
            action = r?.action
        if (
            !p.unit.active ||
            p.unit.health <= 0 ||
            r?.floor !== this.config.floor ||
            !requestValid(action) ||
            !Number.isSafeInteger(r.seq) ||
            !Number.isSafeInteger(r.seq + 1)
        )
            return
        const wallet = a.players.get(id)
        if (!wallet) return
        const before = a.revision,
            rev = a.sequences.get(id) ?? 0
        if (r.seq <= rev) return this.send(p)
        const debug = action.op === "debug" || action.op === "spawn"
        if (
            this.session?.suspended ||
            p.encounter.phase !== "playing" ||
            (action.op !== "close" &&
                (this.expedition?.locked(id) || (debug && (this.session?.deadline || this.expedition?.allowsDebug(p) === false))))
        ) {
            a.sequences.set(id, r.seq)
            return this.send(p)
        }
        const formation = this.formation
        if(formation&&action.op==='use'&&action.id==='stance'){
            a.sequences.set(id,r.seq)
            if (formation.changeStance(p, action.other ?? p.unit.id)) return this.changed()
            return this.send(p,'Troque a postura fora de combate.')
        }
        if (formation && action.op === "use" && action.id.startsWith("recruit:")) {
            a.sequences.set(id, r.seq)
            if (action.id !== formation.recruitment.key || !formation.nearby(p.unit)) return this.send(p, "Oferta indisponível.")
            if (action.other === undefined && !a.panels.get(id)) {
                a.panels.set(id, "recruit")
                a.revision++
                return this.send(p)
            }
            if (action.other && a.panels.get(id) === "recruit" && formation.decide(p, action.id, action.other)){
                if(action.other==="decline" || !formation.npc.size)return this.changed(true)
                return this.changed(true,{exploration:{actor:id,seq:r.seq,recruit:Math.max(...formation.npc.keys())}})
            }
            return this.send(p, "Verifique a formação e o espaço livre no chão.")
        }
        if (a.panels.get(id) === "recruit" && action.op !== "close") {
            a.sequences.set(id, r.seq)
            return this.send(p)
        }
        if (action.op === "use" && action.id.startsWith("door:")) {
            const door = this.sight.geo.interaction.elements.find((d) => "door:" + d.id === action.id)
            if (door && !p.controller.browsing && this.sight.geo.interaction.eligible(p.unit, door)) {
                if (!this.expedition?.use(p, door)) door.activate(p.unit)
            }
            a.sequences.set(id, r.seq)
            return
        }
        const receipt: Receipt = {}
        const message = a.run(id, r.seq, action, this.access(p.unit, action.op === "use" ? action.id : undefined), receipt)
        if (a.revision === before) return this.send(p, message, false, receipt.trade ? receipt : undefined)
        if(action.op==="drink")receipt.exploration={actor:id,seq:r.seq,patient:action.target??p.unit.id,potion:action.id}
        if(action.op==="use" && action.id!=="shop")
            receipt.exploration={actor:id,seq:r.seq,...(receipt.openedChest?{chest:action.id}:{taken:action.id})}
        const npc = action.target && action.op !== "drink" && formation?.companion(action.target)
        if (npc) this.gear.sync(npc.unit, npc.gear.equipped, true)
        else this.gear.sync(p.unit, wallet.equipped, true)
        this.broadcast(p, message, receipt)
    }
    receive(id: string, kind: string, data: unknown) {
        if (this.authority) {
            const p = this.party.find((p) => p.encounter.playerId === id)
            if (p && kind === "economy" && this.session?.lobby.find(id)?.online) this.execute(p, data as Request)
        } else if (id==="host" && kind === "economy-state") this.apply(data as Snapshot)
    }
    activate = (target: Interactive) =>
        target === this.formation?.recruit
            ? this.formation.recruit.activate()
            : target instanceof DungeonObject
              ? target.activate()
              : this.submit({ op: "use", id: "door:" + target.id })
    toggle = () => this.submit({ op: this.blocked ? "close" : "bag", id: "" })
    submit = (action: Action) => this.request(action)
    private request(action: Action) {
        const p = this.local
        if (
            !this.current ||
            this.pending ||
            !p.unit.active ||
            this.session?.deadline ||
            this.session?.suspended ||
            p.encounter.phase !== "playing"
        )
            return
        const r = { floor: this.config.floor, seq: ++this.counter, action }
        if (isTrade(action.op)) this.trading.set(r.seq, r)
        if (this.authority) this.execute(p, r)
        else {
            if (
                action.op === "bag" ||
                action.op === "debug" ||
                action.op === "close" ||
                (action.op === "use" && (action.id === "shop" || action.id.startsWith("recruit:")))
            ) {
                this.pending = true
                this.halt(p, true)
            }
            this.session?.send("economy", r)
        }
    }
    disconnect(p: Participant, removed = false) {
        const id = p.encounter.playerId,
            a = this.authority
        if (a) {
            if (removed && this.roster && a.players.has(id))
                this.roster.seat(p.seat).wallet = { ...structuredClone(a.players.get(id)!), playerId: p.seat }
            if (removed && a.players.delete(id)) {
                this.gear.sync(p.unit, [])
                a.revision++
            }
            if (a.panels.delete(id)) p.epoch++
        }
        if (p === this.local) {
            this.merchantVisit = undefined
            this.trading.clear()
            this.pending = false
            if (this.current) {
                this.current.panel = ""
                this.current.message = ""
                this.publish()
            }
        }
        this.halt(p, false)
    }
    private saveWarning = ""
    tick(delta: number) {
        const a = this.authority
        if (!a) return
        if (this.saveWarning) {
            this.send(this.local, this.saveWarning)
            this.saveWarning = ""
        }
        this.interval += delta
        const check = this.interval >= 150
        if (check) this.interval = 0
        for (const p of this.party) {
            const id = p.encounter.playerId,
                panel = a.panels.get(id)
            if (
                panel &&
                (!p.unit.active ||
                    (panel === "debug" && this.expedition?.allowsDebug(p) === false) ||
                    (panel === "recruit" && !this.formation?.nearby(p.unit)) ||
                    (panel === "shop" && !this.world.nearby(p.unit, "shop")))
            ) {
                a.panels.delete(id)
                a.revision++
                this.send(
                    p,
                    !p.unit.active || panel === "debug"
                        ? ""
                        : panel === "recruit"
                          ? "Você está longe do recruta."
                          : "Você está longe do comerciante.",
                )
                continue
            }
            const last = this.sent.get(id)
            if (
                check &&
                last &&
                p.unit.active &&
                (characterChanged(last, p.unit) ||
                    Array.from(this.formation?.npc.values() ?? []).some(({ unit }) => characterChanged(last.companions[unit.id], unit)))
            )
                this.send(p)
        }
    }
    dispose() {
        this.merchantVisit = undefined
        this.lifetime.dispose()
        this.world.dispose()
        this.sources.clear()
        this.sent.clear()
        this.trading.clear()
        this.current = undefined
    }
}
