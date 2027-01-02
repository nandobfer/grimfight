import { OmenRaven, WildBeast } from "../../../creature/classes/silvano/WildBeast"
import { Silvano } from "../../../creature/classes/Silvano"
import { LichBane } from '../../Items/artifact/LichBane'
import { Slime } from '../../../creature/monsters/Slime'
import { AdventureEnemy } from '../AdventureEnemy'
import { guardsRaised } from '../../MonsterAttacks/EnemyGuards'
import { Summon } from '../../Summon'
import type { Creature } from "../../../creature/Creature"
import { Helyna } from "../../../creature/classes/Helyna"
import { summonState, restoreSummon } from "../Heroes/AdventureSummons"
import type { DungeonVisibility } from "../Dungeon/DungeonVisibility"
import type { Config } from "../Dungeon/DungeonGenerator"
import type { AdventureEnemySimulation } from "../AdventureEnemySimulation"
import type { AdventureEconomyReplication } from "../Multiplayer/AdventureEconomyReplication"
import type { Pilot, Rect } from "../AdventureTypes"
import type { ExpeditionRuntime } from "./ExpeditionRuntime"
import type { ActorState, FloorState } from "./AdventureFloorState"
import { AdventurePersistence, checkpointSources } from "./AdventurePersistence"
import { flights, launch, pendingCombat, resumeCombat } from "./AdventurePendingCombat"
import {Remulo} from "../../../creature/classes/Remulo"

import {Filomena} from "../../../creature/classes/Filomena"
export class AdventureFloorSnapshot {
    private db?: AdventurePersistence
    constructor(
        private config: Config,
        private economy: AdventureEconomyReplication,
        private sight: DungeonVisibility,
        private groups: AdventureEnemySimulation[],
        private flow: ExpeditionRuntime,
        private plans: FloorState["encounters"],
    ) {}

    private actors() {
        const party = this.economy.formation!,
            units = new Map<string, Creature>()
        for (const p of party.humans) units.set(p.seat, p.unit)
        for (const [id, n] of party.npc) units.set(`npc:${id}`, n.unit)
        for (const g of this.groups) for (const a of g.agents) if (!a.actor.master || a.actor.active) units.set(a.spawn.id, a.actor)
        units.set("king", this.flow.ruler)
        for (const [u, id] of this.flow.group.extras()) units.set(id, u)
        for (const u of this.flow.ruler.scene.playerTeam?.minions?.getChildren() ?? [])
            if (u.master && u.id.startsWith("summon:")) units.set(u.id, u)
        return units
    }
    save() {
        if (this.flow.phase === "loading" || this.flow.phase === "lost") return
        const roster = this.economy.roster!,
            party = this.economy.formation!,
            authority = this.economy.authority!,
            geo = this.sight.geo
        party.flushExperience()
        const units = this.actors(),
            ids = new Map([...units].map(([id, u]) => [u, id])),
            actors: ActorState[] = []
        const now = this.flow.ruler.scene.combatClock.nowMs
        for(const [id,u] of units)if(u instanceof Remulo)u.bindReplayIds(ids,id)
        for (const p of party.humans) {
            const wallet = authority.players.get(p.encounter.playerId)!
            roster.seat(p.seat).wallet = { ...wallet, playerId: p.seat }
        }
        for (const p of party.humans) roster.seat(p.seat).stance = p.unit.stance
        const saved = roster.snapshot(
            this.config,
            party.snapshot().members.map(({ serial, name, owner, level, xp, total }) => ({
                experience: { level, xp, total },
                serial,
                name,
                owner: party.people.find((p) => p.encounter.playerId === owner)?.seat ?? (owner as Pilot),
                equipped: structuredClone(party.npc.get(serial)!.gear.equipped),
                stance: party.npc.get(serial)!.unit.stance,
            })),
            party.experience.snapshot(),
        )
        const agents = new Map(this.groups.flatMap((g) => g.agents.map((a) => [a.actor, a] as const)))
        for (const [id, u] of units) {
            // Boss summons are saved once, as `minion`; `summon` stays for the heroes' summons.
            const minion = this.flow.group.minionState(u)
            const { x, y, health } = u.royalShadow?.suspension ?? u
            const { name, active, mana, energy, rage, shield, facing, baseAttackDamage, baseAbilityPower, baseMaxHealth } = u
            actors.push({
                id,
                name,
                x,
                y,
                active,
                health,
                mana: u.army?.form.bonus ? 0 : mana,
                energy,
                rage,
                shield,
                facing,
                target: u.target && ids.get(u.target),
                army:u.army?.snapshot(),
                actions: pendingCombat(u, ids, now),
                raised: guardsRaised.get(u),
                summon: minion || agents.has(u) ? undefined : summonState(u, ids, now),
                form: u instanceof Helyna ? u.formState() : undefined,
                protection: Math.max(0, u.revivalProtectionUntil - now),
                ai: agents.get(u)?.snapshot(now),
                combat: u.adventureCombat?.snapshot(now),
                bases: agents.has(u) || id === "king" || id.startsWith("king:") ? { baseAttackDamage, baseAbilityPower, baseMaxHealth } : undefined,
                lineage: this.flow.group.lineageState(u),
                brood: u instanceof Slime && (agents.has(u) || (u.royalShadow||u.shadowSummoner)&&u.splitGeneration>0) ? {
                    generation: u.splitGeneration, scale: u.baseScale, maxHealth: u.maxHealth,
                    remaining: u.splitRemaining || undefined,
                } : undefined,
                minion,
                items: [...u.items].flatMap((i) =>
                    i.expedition ? [{ id: i.id, hits: i.expedition.hits, elapsed: i.expedition.elapsed,armed:u.pendingAttackBonuses.has(i.scopeKey)||undefined,
                        ...(u.royalShadow?{spent:!!i.expedition.spent}:{}) }] : [],
                ),
            })
        }
        for (const seat of saved.seats)
            if (!units.has(seat.hero)) {
                const previous = roster.saved?.floor?.actors.find((a) => a.id === seat.hero)
                if (!previous) continue
                // An absent owner has no live listeners to discard dead or despawned hosts.
                const actions = { ...previous.actions }
                if(actions.silk?.web){
                    const web=actions.silk.web
                    const members=web.members.filter(id=>units.get(id)?.active)
                    actions.silk={...actions.silk,web:members.length?{...web,members}:undefined}
                }
                if (actions.lunarShots) {
                    actions.lunarShots = actions.lunarShots.flatMap(shot => {
                        if (shot.target !== null && units.has(shot.target)) return [shot]
                        return shot.kind === "arcane" ? [{ ...shot, target: null }] : []
                    })
                }
                if (actions.ranged?.kind === "cassio") {
                    const state = actions.ranged.state
                    if (state.phase === "priority") {
                        const victim = units.get(state.victim)
                        if (!victim?.active || victim.health <= 0) actions.ranged = undefined
                    } else if (state.victim && !units.has(state.victim)) {
                        // Keep the pending strike or return without mutating the previous checkpoint.
                        actions.ranged = { kind: "cassio", state: { ...state, victim: undefined } }
                    }
                }
                if (actions.spores) {
                    actions.spores = actions.spores.filter(({ target }) => {
                        const host = units.get(target)
                        return host?.active && host.health > 0
                    })
                }
                actors.push({ ...previous, actions, target: undefined })
            }
        saved.version = 3
        saved.generator = 2
        saved.boss = this.flow.plan
        saved.goldRemainder = authority.goldRemainder
        saved.floor = {
            actors,
            shots: flights(ids, this.flow.ruler.scene),
            doors: geo.doors.map((d) => d.elapsed),
            memory: this.sight.snapshot(),
            treasure: geo.map.treasure,
            encounters: this.plans,
            layout: this.economy.layout,
            economy: authority.snapshot(),
            selection: party.selection(),
            expedition: this.flow.snapshot(),
        }
        const sources = checkpointSources(saved)
        saved.spent = this.economy.gear.consumed.filter((id) => sources.has(id))
        this.db ??= new AdventurePersistence(authority.loot.catalog)
        this.db.write(roster.saved, saved)
        roster.saved = saved
    }
    resume(s: FloorState, release: (r: Rect) => void) {
        // Saved halves and summons exist again before any actor state or target is applied.
        const battle = s.expedition.phase === "battle"
        if (battle) this.flow.group.restore(s.actors, s.expedition.group)
        this.sight.geo.applyDoors(s.doors, release)
        const masters = this.actors()
        for (const a of s.actors) {
            const half = /^half:(\d+:\d+):\d+$/.exec(a.id)
            if (half && a.brood) {
                const master = masters.get(half[1])!
                const clone = new Slime(master.scene)
                master.team.add(clone)
                clone.baseScale = a.brood.scale
                ;(master.control as AdventureEnemy).adoptHalf(clone,a.id)
                continue
            }
            const guard = /^guard:(\d+:\d+):(\d+)$/.exec(a.id)
            if (!guard) continue
            const master = masters.get(guard[1])!
            guardsRaised.set(master,Number(guard[2])-1)
            Summon.summon(a.name,master,{scale:0.65},a)
        }
        const party = this.economy.formation!,
            units = this.actors(),
            now = this.flow.ruler.scene.combatClock.nowMs
        this.sight.resume(s.memory)
        party.resumeSelection(s.selection)
        const agents = new Map(this.groups.flatMap((g) => g.agents.map((a) => [a.spawn.id, a] as const)))
        // A restored auxiliary needs its shadow caster, which in turn needs the owner's army.
        const rank=(a:ActorState)=>a.summon?.summoner?2:a.summon?1:0
        for (const a of [...s.actors].sort((a,b)=>rank(a)-rank(b))) {
            if (a.summon) restoreSummon(a, units)
            const u = units.get(a.id)
            if (!u) continue
            if (a.bases) {
                u.baseMaxHealth = a.bases.baseMaxHealth
                u.baseAbilityPower = a.bases.baseAbilityPower
                u.baseAttackDamage = a.bases.baseAttackDamage
                u.refreshStats()
            }
            if (battle && a.id === "king") this.flow.group.restoreOriginal(a.lineage)
            if (a.brood && !a.summon && u instanceof Slime) u.restoreSplit(a.brood.generation,a.brood.scale,a.brood.maxHealth,a.id.startsWith('half:'))
            if(a.summon?.beast && !u.adventureCombat)this.economy.gear.rebuild(u)
            if (a.combat && u.adventureCombat) {
                u.adventureCombat.resume(a.combat, now)
                restoreItemProgress(u, a.items)
                if(a.summon?.shadow){
                    u.refreshStats()
                    for(const i of u.items)i.restoreEquipmentStacks?.(u)
                }
                if (!a.summon||a.summon.beast) this.economy.gear.rebuild(u)
            }
            // The species reset during equipment reconstruction clears these combat values.
            if (a.raised !== undefined) guardsRaised.set(u,a.raised)
            if(u instanceof Filomena)u.setPoints(a.actions.silk?.points??0)
            if (a.brood && a.summon && u instanceof Slime)
                u.restoreSplit(a.brood.generation,a.brood.scale,a.brood.maxHealth,!!a.summon.summoner)
            if(a.army)u.army?.resume(a.army)
            u.teleportTo(a.x, a.y)
            u.facing = a.facing
            u.health = a.health
            u.mana = a.army?.bonus ? 0 : a.mana
            u.rage = a.rage
            u.energy = a.energy
            u.shield = a.shield
            u.revivalProtectionUntil = a.protection ? now + a.protection : 0
            if (battle && a.id === "king" && !s.expedition.group) this.flow.group.begin()
            u.setActive(a.active).setVisible(a.active)
            if(u instanceof Remulo&&a.actions.memory)u.restoreMemory(a.actions.memory)
            u.body.enable = a.active
            u.hud?.setVisible(a.active)
            if (a.active) {
                u.idle()
                u.hud?.showHealth()
                u.hud?.showShield()
                u.hud?.showResource(u.getCurrentResourceValue(), u.getCurrentResourceMax())
            } else u.anims.stop()
            if (a.summon?.beast && u instanceof WildBeast) u.resume(a.summon.beast)
        }
        if (battle) this.flow.group.replayMinions()
        for (const a of s.actors) {
            const u = units.get(a.id)
            if (!u) continue
            const target = a.target ? units.get(a.target) : undefined
            u.target = target?.active ? target : undefined
            const pursued = a.summon?.beast?.flight?.pursued
            if (u instanceof OmenRaven) u.resumePursuit(pursued ? units.get(pursued) : undefined)
            if (a.ai) agents.get(a.id)?.resume(a.ai, now)
        }
        this.flow.resume(s.expedition)
        for (const u of units.values()) if (u instanceof Silvano) u.bond.resumeCombat(battle)
    }
    resumeActions(s: FloorState) {
        const units = this.actors()
        for (const actor of s.actors) {
            const u = units.get(actor.id)
            if (u instanceof Helyna && actor.form) {
                u.restoreForm(actor.form)
                u.health = actor.health
                u.hud?.showHealth()
            }
            if (u instanceof Slime && (u.active||u.royalShadow?.absorbed) && actor.brood?.remaining) {
                // The division owns its targeting lock; don't schedule a second release.
                u.resumeDivision(actor.brood.remaining)
                resumeCombat(u, { ...actor.actions, hidden: 0 }, units)
            } else if (u) resumeCombat(u, actor.actions, units)
        }
        for (const g of this.groups) for (const agent of g.agents) agent.resumeActions()
        if(s.expedition.phase==='battle') this.flow.group.boss.replaySpecies()
        launch(s.shots, units)
    }
}
export function restoreItemProgress(u: Creature, items: ActorState["items"]) {
    for (const i of u.items) {
        const p = items.find(v => v.id === i.id || (u instanceof WildBeast && u.matchesItem(v.id, i.id)))
        if (!p || !i.expedition) continue
        if (p.armed && i instanceof LichBane) i.arm(u)
        i.expedition.hits = p.hits
        i.expedition.elapsed = p.elapsed
        if(u.royalShadow)i.expedition.spent='spent' in p&&p.spent===true
    }
}
