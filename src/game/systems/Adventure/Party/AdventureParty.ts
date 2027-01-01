import type { Game } from "../../../scenes/Game"
import { AdventureCompanionEquipment } from "../Economy/AdventureCompanionEquipment"
import type { Copy } from "../Economy/AdventureInventory"
import { CharacterRegistry } from "../../../creature/CharacterRegistry"
import type { Character } from "../../../creature/character/Character"
import type { Creature } from "../../../creature/Creature"
import { Dot } from "../../../objects/StatusEffect/Dot"
import { bodyExtentsOf } from "../../Movement/ArenaBounds"
import { EventBus } from "../../../tools/EventBus"
import { Lifetime } from "../../../tools/Lifetime"
import type { Participant } from "../Multiplayer/AdventureReplication"
import type { AdventureSession } from "../Multiplayer/AdventureSession"
import type { AdventureEconomyReplication } from "../Multiplayer/AdventureEconomyReplication"
import type { DungeonVisibility } from "../Dungeon/DungeonVisibility"
import { distance, type DungeonNavigation } from "../Dungeon/DungeonNavigation"
import { DungeonRecruit } from "../Dungeon/DungeonRecruit"
import { tile, world, type Config } from "../Dungeon/DungeonGenerator"
import { AdventureCompanion } from "./AdventureCompanion"
import type { Strike } from "../Expedition/AdventureStrike"
import type { Point } from "../AdventureTypes"
import { chooseLeader } from "./AdventureCompanionBehavior"
import { AdventureRecruitment, advanceParty, candidates, capacity, companions, draw, recruitable, type Companion } from "./AdventureRecruitment"
import { memberships, rebuild, composition, synergies } from "./AdventureTraits"
import { passiveAbility } from "../AdventureCharacterPresentation"
import { fallenState } from "../AdventureHudPresentation"
import {initialStance} from '../Heroes/AdventureA10'

import { AdventureExperience, companionLevel, entryProgress, memberProgress, validExperience, type Experience } from '../Expedition/AdventureExperience'
type Member = { serial: number; name: Companion; owner: string; level: number; xp: number; total: number; x: number; y: number; leader?: string; state: string }
export type Formation = Experience & { revision: number; offer?: Companion; members: Member[] }
export type PartyView = {
    local: string
    rows: { id: string; name: string; level: number; human: boolean; hp: number; max: number; shield: number; state: string; mana: number; capacity: number; passive: boolean }[]
    preview: boolean
    shared: boolean
    traits: ReturnType<typeof synergies>
}
import { heroFactor } from "../Expedition/AdventureBalance"
export class AdventureParty {
    readonly experience: AdventureExperience
    private pending = new Set<string>()
    readonly recruitment = new AdventureRecruitment()
    readonly npc = new Map<number, { unit: Character; ai: AdventureCompanion; owner: string; gear: AdventureCompanionEquipment }>()
    companion(id: string) {
        const n = this.npc.get(Number(id.slice(4)))
        return n?.unit.id === id ? n : undefined
    }
    ally(id: string) {
        return this.companion(id)?.unit ?? this.humans.find((p) => p.unit.id === id)?.unit
    }
    readonly recruit: DungeonRecruit
    readonly life = new Lifetime()
    private serial = 0
    private roll = 0
    private lastOffer?: Companion
    selection(){
        const {revision,offer}=this.recruitment
        return {revision,offer,serial:this.serial,roll:this.roll,lastOffer:this.lastOffer}
    }
    resumeSelection(s:ReturnType<AdventureParty['selection']>){
        this.serial=s.serial
        this.roll=s.roll
        this.lastOffer=s.lastOffer
        this.recruitment.revision=s.revision
        this.recruitment.offer=s.offer
        this.recruit.set(s.offer)
        if(s.offer&&!this.eligible(s.offer))this.rollOffer()
    }
    private previous = ""
    private next = 0
    private preview = false
    private traits: PartyView["traits"] = []
    private roster = ""
    register?: (serial: number, u?: Character) => void
    constructor(
        private game: Game,
        readonly people: Participant[],
        private nav: DungeonNavigation,
        private sight: DungeonVisibility,
        private config: Config,
        private economy: AdventureEconomyReplication,
        private session?: AdventureSession,
    ) {
        this.experience = new AdventureExperience(entryProgress(economy.roster?.saved))
        this.recruit = new DungeonRecruit(game, sight, () => economy.submit({ op: "use", id: this.recruitment.key }))
        economy.formation = this
        if (economy.authority) {
            this.preview = ['party','a08','a09','a10'].includes(new URLSearchParams(location.search).get('preview')??'')
            if (this.preview) this.life.on(EventBus, "party-preview", this.configure)
            this.rollOffer()
            for(const p of people)if(initialStance(p.unit.name))p.unit.stance=economy.roster?.saved?.seats.find(s=>s.hero===p.seat)?.stance??initialStance(p.unit.name)
            this.recompose()
        }
    }
    get humans() {
        return this.people.filter((p) => !this.session || this.session.lobby.find(p.encounter.playerId))
    }
    difficultyGroup() {
        return {
            humans: this.humans.map(p => p.seat),
            npcs: [...this.npc].filter(([,n]) => n.unit.active).map(([serial]) => serial),
        }
    }
    get names() {
        return this.humans.map((p) => p.unit.name)
    }
    private eligible(name?: Companion) {
        return candidates(this.names, memberships).some((c) => c.name === name)
    }
    private rollOffer(name?: Companion) {
        this.recruitment.set(
            this.eligible(name)
                ? name
                : draw(
                      this.config,
                      this.names,
                      [...this.npc.values()].map((n) => n.unit.name),
                      memberships,
                      this.roll++,
                  ),
        )
        this.lastOffer = this.recruitment.offer
        this.recruit.set(this.recruitment.offer)
    }
    nearby(u: Creature) {
        return this.sight.sees(u, this.recruit) && this.sight.geo.interaction.eligible(u, this.recruit)
    }
    decide(p: Participant, key: string, choice: string) {
        if (
            !this.economy.authority ||
            this.roster !== this.names.join(",") ||
            !this.eligible(this.recruitment.offer) ||
            !p.unit.active ||
            !this.nearby(p.unit) ||
            p.encounter.phase !== "playing"
        )
            return false
        const ok = this.recruitment.decide(
            key,
            choice,
            this.humans.length,
            [...this.npc.values()].map((n) => n.unit.id),
            (name, replace) => this.join(name, p.encounter.playerId, replace),
        )
        if (ok) {
            this.recruit.set()
            if (choice !== "decline") this.recompose()
        }
        return ok
    }
    /** `floor` is where older checkpoints without companion progress last showed them (`capturedFloor`). */
    restore(members: (Pick<Member, "name" | "owner" | "serial"> & { equipped?: Copy[]; experience?: Experience; earned?: number })[], floor?: number) {
        for (const m of members) {
            const progress = memberProgress(m, this.experience.progress, floor ?? this.config.floor)
            if (!this.join(m.name, m.owner, undefined, undefined, m.serial, progress)) throw Error("Entrada ocupada")
            const n = this.npc.get(m.serial)!
            n.gear.equipped = structuredClone(m.equipped ?? [])
            this.economy.authority!.reserve({ inventory: [], equipped: n.gear.equipped })
            this.economy.gear.sync(n.unit, n.gear.equipped)
        }
        if (members.length) this.rollOffer()
        this.recompose()
    }
    /** NPCs chosen in the lobby join at the entrance, around the host, through the same path as every companion. */
    enlist(names: readonly Companion[]) {
        if (!this.economy.authority || !names.length) return
        const owner = this.people[0].encounter.playerId
        for (const name of names) if (!this.join(name, owner, undefined, undefined, this.serial + 1)) throw Error("Entrada ocupada")
        this.rollOffer()
        this.recompose()
    }
    private join(name: Companion, owner: string, replace?: string, remote?: Member, saved?: number, progress?: Experience) {
        this.flushExperience()
        // A recruit joins one level below the heroes with an empty bar; the floor plays no part.
        const entry: Experience = remote
            ? { level: remote.level, xp: remote.xp, total: remote.total }
            : progress ?? { level: companionLevel(this.experience.progress.level), xp: 0, total: 0 }
        const serial = remote?.serial ?? saved ?? ++this.serial
        this.serial = Math.max(this.serial, serial)
        const unit = CharacterRegistry.create(name, this.game, `npc:${serial}`)
        if(initialStance(name))unit.stance=this.economy.roster?.saved?.members.find(m=>m.serial===serial)?.stance??initialStance(name)
        unit.setAdventureLevel(entry.level, heroFactor(entry.level))
        unit.refreshStats()
        if (!unit.baseMaxMana) unit.manaLocked = true
        const e = bodyExtentsOf(unit)
        if (remote) unit.teleportTo(remote.x, remote.y)
        else {
            const around =
                saved || (this.preview && !this.nearby(this.people.find((p) => p.encounter.playerId === owner)!.unit))
                    ? this.people[0].unit
                    : this.recruit
            let found = false
            for (let i = 0; i < 33; i++) {
                const r = Math.ceil(i / 8) * tile * 0.75,
                    a = (i * Math.PI) / 4
                const point = { x: around.x + r * Math.cos(a), y: around.y + r * Math.sin(a) }
                if (
                    !this.nav.clear(around, point, e) ||
                    [...this.game.playerTeam.getChildren(), ...this.game.enemyTeam.getChildren()].some(
                        (t) => t.active && t.id !== replace && distance(t, point) < 40,
                    )
                )
                    continue
                unit.teleportTo(point.x, point.y)
                found = true
                break
            }
            if (!found) {
                unit.destroy()
                return false
            }
        }
        for (const [k, n] of this.npc)
            if (n.unit.id === replace && !this.remove(k, owner)) {
                unit.destroy()
                return false
            }
        this.game.playerTeam.addCombatant(unit)
        const ai = new AdventureCompanion(unit, this.people[0].encounter, this.nav, serial - 1, this.sight)
        ai.leader = this.humans.find((p) => p.encounter.playerId === (remote?.leader ?? owner))?.unit
        if (remote) {
            unit.anims.stop()
            unit.body.enable = false
        } else {
            unit.control = ai
            const clear = () => ai.warn(undefined)
            unit.on("died", clear)
            unit.once("destroy", () => {
                unit.off("died", clear)
                clear()
            })
        }
        this.npc.set(serial, { unit, ai, owner, gear: new AdventureCompanionEquipment() })
        this.experience.join(serial, entry)
        this.register?.(serial, unit)
        return true
    }
    private remove(k: number, actor = this.people[0].encounter.playerId) {
        const { unit: u, gear } = this.npc.get(k)!
        if (this.economy.authority && gear.equipped.length) {
            const p = this.humans.find((p) => p.encounter.playerId === actor)
            if (!p || !this.economy.returnEquipment(p, gear)) return false
            this.economy.gear.sync(u, [])
        }
        this.register?.(k)
        this.npc.delete(k)
        this.experience.leave(k)
        for(const ally of this.game.playerTeam.getChildren(true,true))for(const effect of ally.statusEffects)if(effect.user===u)effect.cancel()
        for (const t of this.game.enemyTeam.getChildren()) {
            if (t.target === u) t.target = undefined
            // Every pulse still calls the caster's calculateDamage. Only dismissal ends it early.
            for (const effect of t.statusEffects) if (effect instanceof Dot && effect.user === u) effect.cancel()
        }
        u.active = false
        u.canBeTargeted = false
        u.destroy()
        return true
    }
    changeStance(p:Participant,id:string){
        const npc=this.companion(id)
        const u=id===p.unit.id?p.unit:npc?.owner===p.encounter.playerId?npc.unit:undefined
        if(!u?.active||!initialStance(u.name)||u.adventureCombat?.fighting||u.casting||u.attacking||u.frozen||u.resourceType!=='mana')return false
        if((u as Character).bond?.engaged)return false
        u.stance=u.stance==='middle'?'back':u.stance==='back'?'front':'middle'
        this.recompose()
        if(this.economy.authority)(u as Character).bond?.explore(false,this.economy.gear)
        return true
    }
    private recompose() {
        const units = [...this.humans.map((p) => p.unit as Character), ...[...this.npc.values()].map((n) => n.unit)]
        this.roster = this.names.join(",")
        this.traits = synergies(units.map((u) => u.name))
        if (this.economy.authority) rebuild(this.game.playerTeam, units, this.economy.gear, () => this.economy.expedition?.bossesDefeated)
        else {
            this.game.playerTeam.activeTraits = composition(units.map((u) => u.name)).filter((t) => t.activeStage)
            for(const t of this.game.playerTeam.activeTraits)if(t.name==='Druid')t.startApplying(units)
        }
        this.next = 0
    }
    // Finish kill listeners (including Noble) before rebuilding their modifier scopes.
    defeated(id: string) {
        if (this.economy.authority && this.game.state === 'fighting') this.pending.add(id)
    }
    flushExperience() {
        if (!this.pending.size) return
        const before = this.experience.progress
        const levels = new Map([...this.npc.keys()].map((k) => [k, this.experience.member(k)?.level]))
        for (const id of this.pending) this.experience.claim(id)
        this.pending.clear()
        const after = this.experience.progress
        if (before === after) return
        const humans = this.humans.map((p) => p.unit as Character)
        const npcs = [...this.npc].map(([k, n]) => ({ unit: n.unit, level: this.experience.member(k)?.level ?? n.unit.level, before: levels.get(k) }))
        const raised = npcs.filter((n) => n.level !== n.before)
        if (before.level !== after.level || raised.length) {
            advanceParty(after.level, humans, npcs)
            if (before.level !== after.level) for (const u of humans) this.economy.gear.rebuild(u)
            for (const n of raised) this.economy.gear.rebuild(n.unit)
        }
        this.next = 0
        this.tick()
        this.economy.changed()
    }
    snapshot(): Formation {
        const { revision, offer } = this.recruitment
        return {
            revision,
            offer,
            ...this.experience.snapshot(),
            members: [...this.npc].map(([serial, { unit: u, owner, ai }]) => ({
                ...(this.experience.member(serial) ?? { level: u.level, xp: 0, total: 0 }),
                serial,
                name: u.name as Companion,
                owner,
                x: u.x,
                y: u.y,
                leader: this.people.find((p) => p.unit === ai.leader)?.encounter.playerId,
                state: ai.state,
            })),
        }
    }
    /** Returns whether the formation was accepted; a refused one leaves the party untouched. */
    apply(f: Formation): boolean {
        if (
            !f ||
            !Array.isArray(f.members) ||
            f.members.length >= capacity ||
            !Number.isSafeInteger(f.revision) ||
            f.revision < this.recruitment.revision ||
            (f.offer && !(recruitable as readonly string[]).includes(f.offer))
        )
            return false
        if (
            !validExperience(f) || f.total < this.experience.progress.total || f.level < this.experience.progress.level ||
            f.members.length + this.humans.length > capacity ||
            new Set(f.members.map((m) => m?.serial)).size !== f.members.length
        )
            return false
        if (
            f.members.some(
                (m) =>
                    !m ||
                    !companions.includes(m.name) ||
                    !Number.isSafeInteger(m.serial) ||
                    m.serial < 1 ||
                    m.serial > 100000 ||
                    !validExperience({ level: m.level, xp: m.xp, total: m.total }) ||
                    m.total > f.total ||
                    this.regresses(m) ||
                    ![m.x, m.y].every(Number.isFinite) ||
                    typeof m.state !== "string",
            )
        )
            return false
        this.experience.sync({ level: f.level, xp: f.xp, total: f.total })
        Object.assign(this.recruitment, { revision: f.revision, offer: f.offer })
        this.recruit.set(f.offer)
        for (const k of this.npc.keys()) if (!f.members.some((m) => m.serial === k)) this.remove(k)
        for (const m of f.members) {
            if (!this.npc.has(m.serial)) this.join(m.name, m.owner, undefined, m)
            this.experience.join(m.serial, { level: m.level, xp: m.xp, total: m.total })
            const ai = this.npc.get(m.serial)!.ai
            ai.leader = this.people.find((p) => p.encounter.playerId === m.leader)?.unit
            ai.state = m.state
        }
        advanceParty(
            f.level,
            this.people.map((p) => p.unit as Character),
            f.members.map((m) => ({ unit: this.npc.get(m.serial)!.unit, level: m.level })),
        )
        this.recompose()
        return true
    }
    /** A companion already in the formation never loses level or experience through a snapshot. */
    private regresses(m: Member) {
        const known = this.experience.member(m.serial), unit = this.npc.get(m.serial)?.unit
        return (!!known && (m.level < known.level || m.total < known.total)) || (!!unit && m.level < unit.level)
    }
    warn(strike?: Strike) {
        if (!this.economy.authority) return
        for (const { ai, unit } of this.npc.values()) ai.warn(unit.active ? strike : undefined)
    }
    tick() {
        this.flushExperience()
        const now = this.game.combatClock.nowMs
        if (now < this.next) return
        this.next = now + 120
        const people = this.humans
        if (this.economy.authority && this.roster !== this.names.join(",")) {
            if (this.recruitment.offer) this.rollOffer()
            this.recompose()
            this.economy.changed(true)
        }
        const online = (p: Participant) => !this.session || !!this.session.lobby.find(p.encounter.playerId)?.online
        const live = people.filter((p) => p.unit.active && online(p)).map((p) => p.unit)
        let changed = false
        const rows: PartyView["rows"] = []
        const add = (u: Creature, human: boolean, state: string) =>
            rows.push({
                id: u.id,
                name: u.name,
                level: (u as Character).level,
                human,
                hp: Math.max(0, Math.ceil(u.health)),
                max: Math.ceil(u.maxHealth),
                shield: Math.ceil(u.shield),
                mana: Math.floor(u.getCurrentResourceValue()),
                capacity: u.getCurrentResourceMax(),
                passive: passiveAbility(u),
                state: u.active ? state : fallenState,
            })
        for (const p of people) add(p.unit, true, online(p) ? "Humano" : "Desconectado")
        for (const { unit: u, ai, owner } of this.npc.values()) {
            if (this.economy.authority && u.active) {
                const original = people.find((p) => p.encounter.playerId === owner)?.unit
                const leader = chooseLeader(u, original, ai.leader, live, this.nav, bodyExtentsOf(u))
                if (leader !== ai.leader) {
                    ai.leader = leader
                    changed = true
                }
            }
            add(u, false, ai.state + (ai.leader ? " · " + ai.leader.name : ""))
        }
        if (changed) this.economy.changed()
        const signature = JSON.stringify(rows) + this.recruitment.revision
        if (signature !== this.previous) {
            this.previous = signature
            this.view = {
                local: this.people.find((p) => p.encounter.playerId === (this.session?.id ?? "local"))!.unit.name,
                rows,
                traits: this.traits,
                preview: this.preview,
                shared: !!this.session?.lobby.shared,
            }
        }
    }
    view?: PartyView
    prepareGroup() {
        for (let i = this.npc.size; i < capacity - this.humans.length; i++)
            this.join(recruitable[i % recruitable.length], this.people[0].encounter.playerId, undefined, undefined, this.serial + 1)
        this.recompose()
        this.economy.changed(true)
    }
    private configure = (action: string) => {
        if (this.game.state !== "fighting" || this.session?.suspended || this.people[0].encounter.phase !== "playing") return
        const owner = this.people[0].encounter.playerId
        if(action==='door' && new URLSearchParams(location.search).get('preview')==='a09') {
            const p = this.people[0].unit, geo = this.nav.geo
            const d = geo.doors.filter(d=>!d.bounds.gate).sort((a,b)=>distance(a.bounds,p)-distance(b.bounds,p))[0]
            if (!d) return
            if (!d.open) return d.activate()
            const r=d.bounds
            let blocked=false
            this.game.forEachCombatant(u=>{
                const b=u.body
                if(u.active && b && b.right>r.x && b.x<r.x+r.width && b.bottom>r.y && b.y<r.y+r.height) blocked=true
            })
            if(!blocked) geo.close(d)
        }else if(action.startsWith('destiny:')&&new URLSearchParams(location.search).get('preview')==='a10'){
            const n=Number(action.slice(8))
            if(Number.isInteger(n)&&n>=0&&n<=100)for(const u of this.game.playerTeam.getChildren())(u as Character).previewDestiny=n||undefined
        }else if(action==='split'){
            const entry=world(this.nav.geo.map.room('entrada'))
            const second=this.people[1]?.unit??this.npc.values().next().value?.unit
            if(second&&this.nav.clear(entry,entry,bodyExtentsOf(second)))second.teleportTo(entry.x,entry.y)
        }else if(action==='wound'){
            for(const u of this.game.playerTeam.getChildren())if(u.active)u.health=Math.max(1,Math.ceil(u.health/2))
        }else if(action==='resource'){
            for(const u of this.game.playerTeam.getChildren())if(u.active&&u.baseMaxMana&&!u.manaLocked)u.gainMana(u.maxMana)
        }else if(action.startsWith('-')){
            const k=Number(action.slice(1))
            if(this.npc.has(k)&&this.remove(k)){this.recruitment.revision++;this.recompose()}
        }else if (action === "gate" || action === "fight" || action === "corridor") {
            const r = world(this.nav.geo.map.room("recrutamento"))
            const enemy = this.game.enemyTeam.getChildren().find((u) => u.active)
            const point = action === "gate" ? this.recruit : enemy
            if (!point) return
            const all = [...this.humans.map((p) => p.unit), ...[...this.npc.values()].map((n) => n.unit)]
            if (action === "corridor" && enemy) {
                const corridor = this.nav.geo.map.links.find(
                    (link) => link.door && !link.door.gate && [link.a, link.b].includes(this.nav.geo.map.room("entrada").id),
                )
                if (!corridor?.door) return
                const d = corridor.door,
                    dx = d.width === tile ? 1 : 0,
                    dy = 1 - dx
                const entry = world(this.nav.geo.map.room("entrada"))
                const sign = Math.sign(dx ? d.x - entry.x : d.y - entry.y)
                const at = (offset: number) => ({ x: d.x + d.width / 2 + sign * dx * offset, y: d.y + d.height / 2 + sign * dy * offset })
                const target = at(1.5 * tile)
                const slots = all.map((_, i) => at(-tile * (1.5 + i * 0.65)))
                const guard = this.game.enemyTeam.getChildren().find((u) => u.active && this.nav.clear(target, target, bodyExtentsOf(u)))
                if (!guard || !all.every((u, i) => this.nav.clear(slots[i], slots[i], bodyExtentsOf(u)))) return
                all.forEach((u, i) => {
                    if (u.active) u.teleportTo(slots[i].x, slots[i].y)
                })
                guard.teleportTo(target.x, target.y)
                return this.economy.changed(true)
            }
            const placed: Point[] = []
            for (const u of all) {
                if (!u.active) continue
                for (let j = 0; j < 48; j++) {
                    const a = Math.atan2(r.y - point.y, r.x - point.x) + (j * Math.PI) / 4,
                        d = tile * (1 + Math.floor(j / 8))
                    const pos = { x: point.x + d * Math.cos(a), y: point.y + d * Math.sin(a) }
                    if (this.nav.clear(pos, pos, bodyExtentsOf(u)) && this.sight.sees(point, pos) && placed.every((p) => distance(p, pos) > 40)) {
                        u.teleportTo(pos.x, pos.y)
                        placed.push(pos)
                        break
                    }
                }
            }
        } else if (action === "clear" || action === "fill") {
            for (const k of this.npc.keys()) this.remove(k)
            if (action === "fill") for (let i = 0; i < capacity - this.humans.length; i++) this.join(companions[i % companions.length], owner)
            this.recruitment.revision++
            this.recompose()
        } else if (action.startsWith("+")) {
            const name = companions.find((n) => n === action.slice(1))
            if (name && this.humans.length + this.npc.size < capacity && this.join(name, owner)) {
                this.recruitment.revision++
                this.recompose()
            }
        } else if (action === "restore") this.rollOffer(this.lastOffer)
        else if (action === "roll") this.rollOffer()
        else {
            const selected = candidates(this.names, memberships).find((c) => c.name === action)
            if (!selected) return
            this.rollOffer(selected.name)
        }
        this.economy.changed(true)
    }
    dispose() {
        this.pending.clear()
        this.warn(undefined)
        this.life.dispose()
        this.recruit.dispose()
        this.npc.clear()
    }
}
