import {validMemory,hasActive,replayFields} from "../../../creature/classes/remulo/GeneticMemory"
import {validEssence} from "../../../fx/RemuloAssimilationFx"
import {vortexMs} from "../../CombatThreats/CombatThreatRegistry"
import {dualDuration} from "../../../creature/classes/KiridoCombat"
import { validSolar } from "../../../creature/classes/UrielRules"
import { validFervor } from "../../../objects/StatusEffect/FervorState"
import { validSave } from '../../FallenLegion/FallenLegionRules'
import { capacity, humanLimit } from '../Party/PartyLimits'
import { SLIME_MAX_SPLIT_GENERATIONS } from '../../../creature/monsters/SlimeSplitPolicy'
import { guardLimits, permittedGuard } from '../../MonsterAttacks/EnemyGuards'
import { BOSS_SPECIES, isBossSpecies } from '../../MonsterAttacks/MonsterAttackPatterns'
import { towerCommonAbilities } from '../../MonsterAttacks/TowerMonsterBalance'
import { usesAreaStrike } from '../../MonsterAttacks/UnderworldStrike'
import { dungeons } from "../Dungeon/DungeonThemeRegistry"
import type { Creature } from "../../../creature/Creature"
import type { summonState } from "../Heroes/AdventureSummons"
import { validHarvestPose, validSpores } from "../../../creature/classes/BolorSpores"
import type { Helyna } from "../../../creature/classes/Helyna"
import { FANDRAL_FLAME_SLASH_DURATION_MS } from "../../../creature/classes/FandralFlameSlash"
import { frostStrikeClock } from "../../../fx/IceCombatGeometry"
import type { AdventureEnemy } from "../AdventureEnemy"
import type { AdventureCombatState } from "../AdventureCombatState"
import type { AdventureParty } from "../Party/AdventureParty"
import type { AdventureEconomy } from "../Economy/AdventureEconomy"
import type { ExpeditionRuntime } from "./ExpeditionRuntime"
import type { Treasure } from "../Dungeon/DungeonTreasure"
import type { encounters } from "../Dungeon/DungeonEncounters"
import type { economyLayout } from "../Dungeon/DungeonEconomyLayout"
import { generate, presets, tile } from "../Dungeon/DungeonGenerator"
import { validPackedSurface } from "../Dungeon/DungeonSurfaceMask"
import { openingMs } from "../Dungeon/DungeonGeometry"
import { restore } from "../Economy/AdventureInventory"
import type { Catalog } from "../Economy/AdventureLoot"
import type { Save } from "./AdventurePersistence"
import { recruitable } from "../Party/AdventureRecruitment"
import { bossPattern, legacyBossPlan } from "./AdventureBossPlan"
import {validRoyal} from "./AdventurePersistence"
import { skeletonSummons } from "../../../creature/monsters/MonsterRoster"
import type { Flight, pendingCombat } from "./AdventurePendingCombat"
import { ECLIPSE_SHIELD_DURATION_MS } from "../../../creature/classes/luna/LunaAspects"

export type ActorState = Pick<Creature, "name" | "x" | "y" | "health" | "mana" | "rage" | "energy" | "shield" | "facing" | "active"> & {
    id: string
    raised?: number
    brood?: import('./AdventureBossGroup').LineageState & { remaining?: number }
    target?: string
    protection: number
    actions: ReturnType<typeof pendingCombat>
    army?:ReturnType<import("../../../creature/classes/serginho/ShadowArmy").ShadowArmy["snapshot"]>
    summon?: ReturnType<typeof summonState>
    form?: ReturnType<Helyna["formState"]>
    ai?: ReturnType<AdventureEnemy["snapshot"]>
    combat?: ReturnType<AdventureCombatState["snapshot"]>
    items: { id: string; hits: number; elapsed: number; armed?: boolean }[]
    bases?: { baseMaxHealth: number; baseAttackDamage: number; baseAbilityPower: number }
    /** A Slime half of the boss lineage (`king:slime:N`). */
    lineage?: import("./AdventureBossGroup").LineageState
    /** An enemy summon of the boss (`king:summon:N`). */
    minion?: import("./AdventureBossGroup").MinionState
}
export type FloorState = {
    treasure?: Treasure
    encounters: ReturnType<typeof encounters>
    layout: ReturnType<typeof economyLayout>
    doors: number[]
    memory: number[][]
    actors: ActorState[]
    economy: ReturnType<AdventureEconomy["snapshot"]>
    selection: ReturnType<AdventureParty["selection"]>
    expedition: ReturnType<ExpeditionRuntime["snapshot"]>
    shots: Flight[]
}
const unique = (ids: string[]) => new Set(ids).size === ids.length
const count = (n: number) => Number.isSafeInteger(n) && n >= 0
// Validation never mutates the topology. Keep only the last floor, without a treasure roll.
let topology: { key: string; map: ReturnType<typeof generate> } | undefined
function validationMap({ theme, size, floor, seed }: Save["config"]) {
    const key = `${theme}:${size}:${floor}:${seed}`
    if (topology?.key !== key) topology = { key, map: generate({ theme, size, floor, seed }, 24, {}) }
    return topology.map
}
export function validateFloor(save: Save, catalog: Catalog, seen: Set<string>) {
    const s = save.floor!,
        { width, height } = presets[save.config.size]
    function requireValid(ok: boolean) {
        if (!ok) throw Error("Andar inválido")
    }
    const inside = ({ x, y }: { x: number; y: number }) =>
        Number.isFinite(x) && Number.isFinite(y) && x >= 0 && y >= 0 && x < width * tile && y < height * tile
    const { market, rewarded, queue, serial, potionSerial, debugSerial } = s.economy
    requireValid(
        [serial, potionSerial, debugSerial, s.selection.serial, s.selection.revision, s.selection.roll, s.expedition.revision].every(count),
    )
    requireValid(!s.selection.offer || (recruitable as readonly string[]).includes(s.selection.offer))
    const map = validationMap(save.config)
    const walkable = (p: { x: number; y: number }) => inside(p) && map.free(Math.floor(p.x / tile), Math.floor(p.y / tile))
    requireValid(
        s.doors.length === map.doors.length &&
            s.doors.every((t) => Number.isFinite(t) && t >= -1 && t <= openingMs) &&
            s.memory.length <= width * height &&
            new Set(s.memory.map((row) => row[0])).size === s.memory.length &&
            s.memory.every((r) => validPackedSurface(r, width * height)),
    )
    const chests = s.layout.chests.map((c) => c.id),
        enemies = s.encounters.flatMap((g) => g.members)
    requireValid(
        unique(chests) &&
            walkable(s.layout.shop) &&
            s.layout.chests.every(
                (c) =>
                    walkable(c) &&
                    /^chest:\d+$/.test(c.id) &&
                    !!map.rooms[Number(c.id.slice(6))] &&
                    ["chest", "treasure"].includes(c.source),
            ),
    )
    requireValid(s.layout.chests.filter((c) => c.source === "treasure").length === Number(!!s.treasure))
    const treasure = s.treasure
    if (treasure) {
        const room = map.rooms[treasure.room],
            links = map.links.filter((l) => l.a === treasure.room || l.b === treasure.room)
        const defenders = s.encounters.find((g) => g.room === treasure.room)
        requireValid(
            room?.role === "sala" &&
                links.length === 1 &&
                links[0].door?.id === treasure.door &&
                treasure.guards.length === 3 &&
                treasure.guards.every((g,i)=>g.name===dungeons[save.config.theme].family[i===0?1:0]) &&
                defenders?.members.length === 3 &&
                defenders.members.every((u, i) => u.id === `${room.id}:${i}` && u.name === treasure.guards[i].name) &&
                s.layout.chests.some(
                    (c) => c.id === `chest:${room.id}` && c.source === "treasure" && c.x === treasure.chest.x && c.y === treasure.chest.y,
                ),
        )
    }
    const ids = s.actors.map((a) => a.id),
        validIds = new Set<string>(["king", ...save.seats.map((a) => a.hero), ...save.members.map((m) => `npc:${m.serial}`)])
    requireValid(
        s.encounters.every(
            (g) =>
                map.rooms[g.room]?.role === "sala" &&
                g.members.length > 0 &&
                g.members.length <= 3 &&
                g.members.every((u, i) => u.id === `${g.room}:${i}` && count(u.seed)),
        ),
    )
    const owners = new Map<string, string>([
        ...save.seats.map((p) => [p.hero, p.hero] as const),
        ...save.members.map((m) => [`npc:${m.serial}`, m.name] as const),
    ])
    const clones = new Set<string>()
    const slots=new Set<string>()
    const dice = s.economy.dice
    if (dice !== undefined)
        requireValid(
            Array.isArray(dice) && unique(dice) && dice.every((k) => typeof k === "string" && /^(sorita|npc:\d+):(king|\d+:\d+)$/.test(k)),
        )
    for (const a of s.actors) {
        const army=a.army
        if(army)requireValid(owners.get(a.id)==='serginho'&&a.name==='serginho'&&army.waiting===!!a.combat?.revival&&Array.isArray(army.guard)&&Array.isArray(army.candidates)&&
            validRoyal([...army.guard,...army.candidates],catalog)&&count(army.order)&&typeof army.waiting==='boolean'&&typeof army.engaged==='boolean'&&
            Array.isArray(army.attempted)&&army.attempted.every(id=>typeof id==='string')&&unique(army.attempted)&&
            Number.isFinite(army.remaining)&&army.remaining>=0&&army.remaining<=5000&&(!army.bonus?
                army.remaining===0:[army.bonus.ad,army.bonus.ap,army.bonus.shield,army.bonus.speed].every(n=>Number.isFinite(n)&&n>=0)))
        const m = a.summon
        if (!m) continue
        const learned=owners.get(m.owner)==="remulo"?s.actors.find(t=>t.id===m.owner)?.actions.memory?.entries:undefined
        if(m.memoryId!==undefined)requireValid(!!learned?.some(e=>e.id===m.memoryId&&e.name===(a.name==="chichi"?"chichi":"zairon")))
        const clone = owners.get(m.owner) === "chichi" || (a.name==="chichi"&&!!learned?.some(e=>e.name==="chichi"))
        const monarch=owners.get(m.owner)==="serginho"
        if(m.summoner!==undefined){
            const caster=s.actors.find(t=>t.id===m.summoner)
            const half=caster?.name==='slime'&&a.name==='slime'&&!!a.brood&&a.brood.generation>0&&!!caster.brood
            requireValid(monarch&&!m.shadow&&!!caster&&caster.summon?.owner===m.owner&&!!caster.summon.shadow&&
                (half||caster.health>0&&(caster.active||caster.summon.shadow.absorbed)&&
                (caster.name==='skeleton_necromancer'&&skeletonSummons.includes(a.name)||caster.name==='lich'&&a.name==='skeleton')))
        }
        if(m.shadow){
            const owner=s.actors.find(o=>o.id===m.owner)?.army
            const key=`${m.owner}:${m.shadow.id}`
            requireValid(monarch&&!!owner&&!slots.has(key)&&typeof m.shadow.absorbed==='boolean'&&typeof m.shadow.revived==='boolean'&&
                (m.shadow.pendingReturn===undefined||m.shadow.pendingReturn===true&&m.shadow.absorbed&&!owner.bonus)&&
                (!m.shadow.absorbed||(!a.active&&a.health>0&&(!!owner.bonus||m.shadow.pendingReturn===true)))&&
                [...owner.guard,...owner.candidates].some(d=>d.id===m.shadow?.id&&d.species===a.name))
            slots.add(key)
        }
        const beast=owners.get(m.owner)==="silvano"
        requireValid(beast===!!m.beast)
        if(m.beast){
            const b=m.beast,key=`${m.owner}:${b.slot}`
            const stance=save.seats.find(u=>u.hero===m.owner)?.stance??save.members.find(u=>`npc:${u.serial}`===m.owner)?.stance??"front"
            requireValid(!slots.has(key)&&[0,1].includes(b.slot)&&
                (b.flight?.angle===undefined || Number.isFinite(b.flight.angle)) &&
                (b.spent===undefined || (Array.isArray(b.spent) && b.spent.every(id=>typeof id==="string" && a.items.some(i=>i.id===id)))) &&
                a.name===(stance==="front"?"pastor_bear":stance==="middle"?"pastor_wolf":"pastor_raven")&&
                [b.call,b.remaining,b.energy,b.rage].every(n=>Number.isFinite(n)&&n>=0)&&typeof b.mourning==="boolean"&&
                (a.name==="pastor_raven"?!!b.flight&&["orbit","approach","dive","recover","rise"].includes(b.flight.phase)&&Number.isFinite(b.flight.time)&&b.flight.time>=0:!b.flight))
            slots.add(key)
        }
        if (clone) {
            const key=m.memoryId?JSON.stringify([m.owner,m.memoryId]):m.owner
            requireValid(!clones.has(key))
            clones.add(key)
        }
        requireValid(
            /^summon:[1-9]\d{0,8}$/.test(a.id) &&
                !validIds.has(a.id) &&
                (beast|| (monarch && (!!m.shadow||!!m.summoner||a.name==="slime")) || (clone
                    ? a.name === "chichi" && Number.isFinite(m.remaining) && (m.remaining ?? -1) >= 0
                    : (owners.get(m.owner) === "zairon"||learned?.some(e=>e.name==="zairon")) &&
                      [
                          "skeleton",
                          "skeleton_archer",
                          "armored_skeleton",
                          "skeleton_assassin",
                          "skeleton_drainer",
                          "skeleton_pyromancer",
                          "skeleton_cryomancer",
                      ].includes(a.name))) &&
                [
                    m.baseScale,
                    m.baseSpeed,
                    m.baseMaxHealth,
                    m.baseAttackDamage,
                    m.baseAbilityPower,
                    m.damage,
                    m.power,
                    m.maxHealth,
                    m.armor,
                    m.speed,
                    m.attackSpeed,
                ].every(Number.isFinite),
        )
        validIds.add(a.id)
    }
    const plan = save.boss ?? legacyBossPlan(save.config.theme),
        pattern = bossPattern(plan)
    // Boss encounter extras: Slime halves of the lineage and the boss' own summons.
    let extras = 0
    const guarded = new Set<string>()
    let lichGuards = 0
    for (const a of s.actors) {
        const half = /^half:(\d+:\d+):([1-9]\d*)$/.exec(a.id)
        if (half || a.brood) {
            const state = a.brood
            requireValid(!!state && count(state.generation) && state.generation <= SLIME_MAX_SPLIT_GENERATIONS &&
                (state.remaining === undefined || (state.generation > 0 && Number.isFinite(state.remaining) && state.remaining > 0)) &&
                [state.scale,state.maxHealth].every(v => Number.isFinite(v) && v > 0) &&
                a.name==='slime' && !a.lineage && !a.minion &&
                (a.summon ? (!!a.summon.shadow||!!a.summon.summoner)&&state.generation>0&&
                    state.scale===a.summon.baseScale&&state.maxHealth===a.summon.maxHealth&&!a.ai&&!a.bases :
                    enemies.some(e=>e.name==='slime' && e.id===(half?.[1] ?? a.id)) && !!a.ai && !!a.bases))
            if (half) {
                requireValid(!!state && state.generation > 0 && Number(half[2]) < 2**SLIME_MAX_SPLIT_GENERATIONS)
                validIds.add(a.id)
                continue
            }
        }
        if (a.raised !== undefined) {
            const limits = guardLimits(a.name)
            requireValid(!!limits && count(a.raised) && a.raised <= limits.total &&
                (a.name === 'lich' ? a.id === 'king'||!!a.summon?.shadow&&owners.get(a.summon.owner)==='serginho'
                    : enemies.some(e=>e.id===a.id && e.name===a.name)))
        }
        const guard = /^guard:(\d+:\d+):([1-9]\d*)$/.exec(a.id)
        if (guard) {
            const master = s.actors.find(u=>u.id===guard[1])
            requireValid(!!master?.active && master.health>0 && master.name==='skeleton_necromancer' &&
                permittedGuard(master.name,a.name,Number(guard[2])-1,0) && master.raised===Number(guard[2]) &&
                !guarded.has(master.id) && !!a.ai && !!a.bases && a.active && a.health>0 && !a.summon && !a.minion && !a.lineage)
            guarded.add(guard[1])
            validIds.add(a.id)
            continue
        }
        if (a.id === "king") {
            // The original Slime body also changes size and generation when it splits.
            const l = a.lineage
            requireValid(
                !a.minion &&
                    (!l || (plan.monster === "slime" && a.name === "slime" && count(l.generation) &&
                        [l.scale, l.maxHealth].every((v) => Number.isFinite(v) && v > 0))),
            )
            continue
        }
        const m = /^king:(slime|summon):([1-9]\d{0,8})$/.exec(a.id)
        if (!m) {
            requireValid(!a.lineage && !a.minion)
            continue
        }
        const l = a.lineage, n = a.minion
        requireValid(
            !validIds.has(a.id) && !a.summon && !a.ai && !!a.bases &&
                (m[1] === "slime"
                    ? plan.monster === "slime" && a.name === "slime" && !!l && !n && count(l.generation) && l.generation > 0 &&
                      [l.scale, l.maxHealth].every((v) => Number.isFinite(v) && v > 0)
                    : (plan.monster === "skeleton_necromancer" && skeletonSummons.includes(a.name) ||
                       plan.monster === 'lich' && s.expedition.phase === 'battle' &&
                       Number(m[2]) <= (s.actors.find(u=>u.id==='king')?.raised ?? 0) &&
                       permittedGuard('lich',a.name,Number(m[2])-1,a.active ? lichGuards++ : 0)) && !!n && !l &&
                      Number.isFinite(n.baseScale) && n.baseScale > 0),
        )
        extras = Math.max(extras, Number(m[2]))
        validIds.add(a.id)
    }
    const groupState = s.expedition.group
    if (groupState)
        requireValid(
            count(groupState.serial) && groupState.serial >= extras && Number.isFinite(groupState.max) && groupState.max >= 0 &&
                (groupState.carrier === "king" || (/^king:slime:\d+$/.test(groupState.carrier) && ids.includes(groupState.carrier))),
        )
    for (const u of enemies) {
        requireValid(
            /^\d+:\d+$/.test(u.id) &&
                !validIds.has(u.id) &&
                dungeons[save.config.theme].family.includes(u.name) &&
                walkable(u.origin) &&
                u.patrol.length > 0 &&
                u.patrol.every(walkable),
        )
        validIds.add(u.id)
    }
    requireValid(
        unique(ids) &&
            [...validIds].every((id) => save.seats.some((a) => a.hero === id) || ids.includes(id)) &&
            s.actors.every(
                (a) =>
                    validIds.has(a.id) &&
                    inside(a) &&
                    (!a.target || validIds.has(a.target)) &&
                    (a.summon?.beast?.flight?.pursued === undefined || validIds.has(a.summon.beast.flight.pursued)) &&
                    typeof a.active === "boolean" &&
                    [a.health, a.mana, a.energy, a.rage, a.shield, a.protection].every(Number.isFinite) &&
                    a.items.every(
                        (i) => count(i.hits) && Number.isFinite(i.elapsed) && (i.armed === undefined || typeof i.armed === "boolean") &&
                            (!('spent' in i)||typeof i.spent==='boolean'),
                    ),
            ),
    )
    requireValid(
        s.shots.every(
            (f) =>
                validIds.has(f.owner) &&
                (f.memoryId===undefined||((f.kind==="orb"||f.kind==="fireball")&&s.actors.some(a=>a.id===f.owner&&
                    a.actions.memory?.entries.some(m=>m.id===f.memoryId&&(m.name==="banguela"||(m.name==="chichi"&&f.kind==="orb"))))))&&
                inside(f) &&
                Number.isFinite(f.angle) &&
                (f.velocity === undefined || (Number.isFinite(f.velocity?.x) && Number.isFinite(f.velocity?.y))) &&
                (f.consumed === undefined || typeof f.consumed === "boolean") &&
                (f.multiplier === undefined || Number.isFinite(f.multiplier)) &&
                (!f.hit || f.hit.every((k) => validIds.has(k))) &&
                (f.kind !== "shield" || (count(f.bounces!) && f.bounces! > 0 && f.bounces! <= 3)) &&
                (f.kind !== "cleave" || Number.isFinite(f.multiplier)) &&
                (f.kind !== "drill" || (Number.isFinite(f.damage) && Number.isFinite(f.remaining) && f.remaining! >= 0)) &&
                (!f.intended || validIds.has(f.intended)) &&
                (f.kind !== "gel" || (!!f.intended && validIds.has(f.intended) && f.intended!==f.owner && s.actors.some(a=>a.id===f.owner && a.name==="remulo"))) &&
                (f.kind!=="silk" || (!!f.intended&&f.intended!==f.owner&&s.actors.some(a=>a.id===f.owner&&a.name==="filomena")&&
                    (f.damage===undefined||Number.isFinite(f.damage)&&f.damage>=0))) &&
                (f.kind !== "cassio" || (!!f.intended && f.intended !== f.owner && s.actors.some(a=>a.id===f.owner && a.name==="cassio"))) &&
                (!f.orb || Object.entries(f.orb).every(([k, v]) => (k === "source" ? typeof v === "string" : Number.isFinite(v)))) &&
                (f.remaining === undefined || (Number.isFinite(f.remaining) && f.remaining >= 0)) &&
                [
                    "basic",
                    "piercing",
                    "volley",
                    "silver",
                    "fireball",
                    "shield",
                    "cleave",
                    "ice",
                    "lance",
                    "knife",
                    "orb",
                    "bubble",
                    "nova",
                    "holy",
                    "cassio",
                    "gel",
                    "silk",
                    "snow",
                    "water",
                    "drill",
                    "deathbolt",
                ].includes(f.kind),
        ),
    )
    for (const a of s.actors) {
        if(a.actions.memory!==undefined){
            const {cleric,vortex,vortexGroup,pulls}=a.actions.memory
            const souls=a.actions.memory.essences
            if(souls!==undefined)requireValid(Array.isArray(souls)&&souls.every(validEssence))
            requireValid(vortexGroup==null||typeof vortexGroup==="string"&&vortexGroup.length>0)
            if(pulls!==undefined)requireValid(Array.isArray(pulls)&&pulls.every(p=>p&&count(p.id)&&[p.x,p.y,p.elapsed,p.duration].every(Number.isFinite)&&p.elapsed>=0&&p.duration>=200&&p.duration<=450))
            requireValid(a.name==="remulo"&&validMemory(a.actions.memory)&&Number.isFinite(vortex)&&vortex>=0&&vortex<=vortexMs&&
                !!cleric&&[cleric.hp,cleric.ad,cleric.ap].every(v=>Number.isFinite(v)&&v>=0))
        }
        if(a.actions.legion!==undefined)requireValid(a.name==='maximus'&&a.active&&!a.actions.shieldLock&&validSave(a.actions.legion,a.shield,validIds))
        if(a.actions.stuns!==undefined)requireValid(Array.isArray(a.actions.stuns)&&a.actions.stuns.every(v=>v&&Number.isFinite(v.remaining)&&v.remaining>0&&s.actors.some(actor=>actor.id===v.user&&(actor.name==='maximus'||actor.actions.memory?.entries.some(m=>m.name==="maximus")))))
        if (a.actions.attacks !== undefined) requireValid(count(a.actions.attacks))
        if (a.combat?.sniperSpent !== undefined) requireValid(typeof a.combat.sniperSpent === "boolean")
        if (a.combat?.contactGroup !== undefined)
            requireValid(a.name==="remulo" && typeof a.combat.contactGroup==="string" && a.combat.contactGroup.length>0)
        requireValid(walkable(a) && a.protection >= 0 && Number.isFinite(a.actions.hidden) && a.actions.hidden >= 0)
        if(a.id==='king') {
            requireValid(a.name===plan.monster)
            const {attack,pending}=a.actions
            if (pending !== undefined) requireValid(!!attack && pending !== a.id && validIds.has(pending))
            if (attack) requireValid(!s.expedition.boss.strike && typeof attack.key === 'string' && count(attack.startFrame) &&
                [attack.frameRate,attack.impact,attack.accumulator,attack.nextTick].every(Number.isFinite) && attack.frameRate > 0)
        }
        if(a.actions.recovery!==undefined)requireValid(Number.isFinite(a.actions.recovery)&&a.actions.recovery>=0)
        if (a.actions.shadowCast !== undefined) {
            const {strike: w, raw} = a.actions.shadowCast
            const shadow = a.summon?.shadow
            const army = s.actors.find(o => o.id === a.summon?.owner)?.army
            const source = army && [...army.guard, ...army.candidates].find(d => d.id === shadow?.id)
            const attack = isBossSpecies(a.name) ? BOSS_SPECIES[a.name].pattern[w.kind] : undefined
            const leap = a.name === 'forest_wolf' || a.name === 'abyssal_crawler'
            const point = (p: {x:number;y:number}) => Number.isFinite(p.x) && Number.isFinite(p.y)
            // Strips and parallel lanes may extend past the map. Only a landing moves the actor.
            requireValid(!!shadow && !!source && a.health > 0 && (a.active || shadow.absorbed) &&
                count(w.kind) && w.name === source.ability && inside(w.origin) && !w.regions &&
                [w.angle,w.radius,w.length,w.duration,w.remaining].every(Number.isFinite) &&
                w.radius > 0 && w.length >= 0 && w.remaining > 0 && w.remaining <= w.duration &&
                Array.isArray(w.points) && w.points.length > 0 && w.points.every(point) &&
                (leap ? !!w.landing && inside(w.landing) : w.landing === undefined) &&
                (attack ? attack.name === w.name && attack.shape === w.shape && attack.preparation === w.preparation :
                    Object.hasOwn(towerCommonAbilities,a.name) && w.kind === 0 && !w.preparation &&
                    w.points.length === 1 && ['strip','cone','circles'].includes(w.shape ?? '')) &&
                (attack?.shape === 'strip' && attack.layout ?
                    Array.isArray(w.lanes) && w.lanes.length > 0 && w.lanes.every(l => !l.lanes && !l.regions &&
                        l.shape === 'strip' && point(l.origin) && l.points.length === 1 && point(l.points[0]) &&
                        [l.angle,l.length,l.radius].every(Number.isFinite)) : !w.lanes) &&
                (attack || usesAreaStrike(a.name) ? raw === undefined : raw !== undefined && Number.isFinite(raw) && raw >= 0))
        }
        // Boss strikes carry their own control, so a root or web can come from any theme's boss.
        if(a.actions.binds)requireValid(a.actions.binds.every(b=>(save.config.theme==='forgotten-forest'||b.user==='king'||b.user.startsWith('king:'))&&validIds.has(b.user)&&['web','root'].includes(b.kind)&&Number.isFinite(b.remaining)&&b.remaining>0))
        for (const w of [a.ai?.warning, a.actions.blizzard]) {
            if (!w) continue
            if (w.landing !== undefined) requireValid(a.name === 'abyssal_crawler' && walkable(w.landing))
            requireValid(['kobold_raider','drake','kobold_bomber','solar_construct','celestial_sentinel','abyssal_crawler','void_watcher','infernal_brute','wraith','forest_wolf','forest_spider','ice_elemental','skeleton_cryomancer'].includes(a.name) && (w !== a.actions.blizzard || a.name === 'skeleton_cryomancer') && w.shape===(['infernal_brute','celestial_sentinel'].includes(a.name) ? 'cone' : ['drake','kobold_raider','solar_construct','forest_wolf','abyssal_crawler'].includes(a.name)?'strip':'circles') && w.points.length===1 && w.points.every(inside)&&inside(w.origin)&&w.remaining>0&&w.remaining<=w.duration&&!w.lanes&&[w.angle,w.duration,w.radius,w.length].every(Number.isFinite)&&w.radius>0)
        }
        const spawn = enemies.find((e) => e.id === a.id)
        if (spawn) requireValid(spawn.name === a.name && !!a.ai && !!a.bases && a.active !== rewarded.includes(a.id))
        if (a.ai)
            requireValid(
                count(a.ai.rng) &&
                    Number.isFinite(a.ai.rest) &&
                    Number.isFinite(a.ai.behavior.remaining) &&
                    ["patrol", "pursuit", "search", "return", "combat"].includes(a.ai.behavior.state),
            )
        if (a.combat)
            requireValid(
                count(a.combat.generation) && Number.isFinite(a.combat.remaining) && Object.values(a.combat.arcane).every(Number.isFinite),
            )
        validateActions(a)
        const rows=a.actions.replays
        if(rows!==undefined){
            requireValid(a.name==="remulo"&&!!a.actions.memory&&Array.isArray(rows)&&unique(rows.map(r=>r.id)))
            for(const {id,action} of rows){
                const m=a.actions.memory!.entries.find(e=>e.id===id)
                if(!m||!hasActive(m))throw Error("Unknown replay")
                requireValid(Object.keys(action).every(key=>replayFields[m.name]?.includes(key)))
                if(action.legion)requireValid(a.active&&validSave(action.legion,a.shield,validIds))
                if(action.ray)requireValid(validIds.has(action.ray.target!))
                if(action.empowered!==undefined)requireValid(typeof action.empowered==="boolean")
                if(action.casts!==undefined)requireValid(count(action.casts))
                // Only the physical actor owns the basic attack and its pending Aurora.
                validateActions({...a,name:m.name,actions:{burns:[],freezes:[],...action}})
            }
        }
    }
    function validateActions(a:Omit<ActorState,"actions">&{
        actions:Partial<ActorState["actions"]>&Pick<ActorState["actions"],"burns"|"freezes">
    }){
        if (a.actions.storms)
            requireValid(
                a.actions.storms.every(
                    (b) =>
                        a.name === "jadis" &&
                        inside(b) &&
                        [b.elapsed, b.duration, b.damage, b.freeze].every(Number.isFinite) &&
                        b.elapsed >= 0 &&
                        b.elapsed < b.duration &&
                        b.hit.every((id) => validIds.has(id)),
                ),
            )
        if (a.actions.ranged) requireValid(validActions(a.actions.ranged, a.name, validIds, inside))
        const { attack, freezes, burns, ray, follow } = a.actions
        const {silk,roots}=a.actions
        if(silk!==undefined){
            requireValid(a.name==="filomena"&&!!silk&&count(silk.points))
            const web=silk.web
            if(web!==undefined)requireValid(!!web&&a.active&&typeof web.radial==="boolean"&&
                (web.origin===undefined||web.radial&&!!web.origin&&inside(web.origin))&&
                (web.radial?typeof web.group==="string"&&!!web.group:web.group===undefined||typeof web.group==="string")&&Number.isFinite(web.remaining)&&
                web.remaining>0&&web.remaining<=(web.radial?5000:4000)&&Array.isArray(web.members)&&
                (web.radial||web.members.length<=4)&&unique(web.members)&&web.members.every(id=>id!==a.id&&validIds.has(id)))
        }
        const weaver=(id:string)=>s.actors.some(o=>o.id===id&&o.name==="filomena")
        if(roots!==undefined)requireValid(Array.isArray(roots)&&roots.every(r=>weaver(r.user)&&
            Number.isFinite(r.remaining)&&r.remaining>0&&r.remaining<=2000))
        const { step, lava, aegis, slash, waves, winds } = a.actions
        const cast = a.actions.novaCast
        if (cast)
            requireValid(
                a.name === "ymir" &&
                    (cast.pending === true ||
                        (cast.pending === false &&
                            count(cast.startFrame) &&
                            Number.isFinite(cast.accumulator) &&
                            cast.accumulator >= 0 &&
                            Number.isFinite(cast.nextTick) &&
                            cast.nextTick > 0)),
            )
        if (a.combat?.recasts)
            requireValid(
                a.combat.recasts.every(
                    (r) => Number.isFinite(r.remaining) && r.remaining >= 0 && Number.isFinite(r.multiplier) && r.multiplier > 0,
                ),
            )
        if (a.combat) requireValid([a.combat.blood ?? 0, a.combat.revival ?? 0].every((v) => Number.isFinite(v) && v >= 0))
        const { gas, storm, heals } = a.actions
        const { lunarShots, lunarShield } = a.actions
        if(lunarShield!==undefined)requireValid(Number.isFinite(lunarShield)&&lunarShield>=0)
        const { eclipseShields } = a.actions
        if (eclipseShields !== undefined) {
            requireValid(a.name === "luna" && !!lunarShield && Array.isArray(eclipseShields))
            for (const layer of eclipseShields) requireValid(
                Number.isFinite(layer?.amount) && layer.amount > 0 &&
                Number.isFinite(layer.remainingMs) && layer.remainingMs >= 0 && layer.remainingMs <= ECLIPSE_SHIELD_DURATION_MS,
            )
        }
        if(lunarShots!==undefined){
            requireValid(a.name==="luna" && Array.isArray(lunarShots))
            for(const shot of lunarShots)requireValid((shot.target===null ? shot.kind==="arcane" : validIds.has(shot.target))&&["arrow","arcane","orb"].includes(shot.kind)&&
                [shot.power,shot.angle,shot.wait,shot.bend,shot.x,shot.y,shot.vx,shot.vy].every(Number.isFinite)&&
                count(shot.volley)&&shot.wait>=0&&shot.wait<=450&&shot.power>=0&&Math.abs(shot.bend)<=1&&
                (shot.remaining===undefined||(Number.isFinite(shot.remaining)&&shot.remaining>=0)))
        }
        if (a.actions.solar !== undefined) requireValid(a.name === "uriel" && validSolar(a.actions.solar,inside))
        const tides=a.actions.tides
        if(tides!==undefined) requireValid(a.name==='neryssa'&&Array.isArray(tides)&&
            tides.every(t=>t && Number.isSafeInteger(t.id)&&t.id>0 &&
                Number.isSafeInteger(t.total)&&t.total>=3&&t.total%2===1&&
                Number.isSafeInteger(t.done)&&t.done>=0&&t.done<t.total&&
                [t.x,t.y,t.angle,t.elapsed,t.multiplier,t.zone?.x,t.zone?.y,t.zone?.width,t.zone?.height].every(Number.isFinite)&&
                t.elapsed>=0&&t.multiplier>0&&t.zone.width>0&&t.zone.height>0&&
                (t.target===undefined||typeof t.target==='string')&&
                (t.zone.cells===undefined||Array.isArray(t.zone.cells)&&t.zone.cells.every(Number.isSafeInteger)))&&
            new Set(tides.map(t=>t.id)).size===tides.length)
        if (a.actions.cleaves !== undefined) {
            requireValid(["helyna","uriel"].includes(a.name) && Array.isArray(a.actions.cleaves))
            for (const { target, bounds, facing, remaining, impacted, origin, reversed, contactMs } of a.actions.cleaves) {
                if (reversed !== undefined) requireValid(a.name === "uriel" && typeof reversed === "boolean")
                if (contactMs !== undefined) requireValid(a.name === "uriel" && Number.isFinite(contactMs) && contactMs >= 0 &&
                    contactMs < FANDRAL_FLAME_SLASH_DURATION_MS && (contactMs !== 0 || impacted))
                if (origin !== undefined) requireValid(a.name === "uriel" && !!origin && inside(origin))
                requireValid((target === undefined || validIds.has(target)) && ["up", "down", "left", "right"].includes(facing) &&
                    typeof impacted === "boolean" && Number.isFinite(remaining) && remaining >= 0 && remaining <= FANDRAL_FLAME_SLASH_DURATION_MS &&
                    !!bounds && [bounds.minX, bounds.minY, bounds.maxX, bounds.maxY].every(Number.isFinite) &&
                    bounds.minX < bounds.maxX && bounds.minY < bounds.maxY)
            }
        }
        const crossing = a.actions.companion?.crossing
        if (crossing)
            requireValid(
                a.name === "saulo" && inside(crossing.end) && typeof crossing.fleeing === "boolean" &&
                    (crossing.past === undefined || (Number.isFinite(crossing.past) && crossing.past > 0)) &&
                    (crossing.passed === undefined || typeof crossing.passed === "boolean"),
            )
        if (a.actions.orbs)
            requireValid(
                ["chichi", "banguela"].includes(a.name) &&
                    a.actions.orbs.every((o) => inside(o) && Number.isFinite(o.remaining) && (a.name === "banguela" ? o.remaining > 0 : o.remaining >= 0)),
            )
        const { chains, channel, fire, nukes } = a.actions
        if(a.actions.aurora!==undefined)requireValid(a.name==="remulo"&&!!attack&&attack.startFrame>=attack.impact-1&&attack.startFrame<6&&
            a.actions.aurora!==a.id&&validIds.has(a.actions.aurora)&&!!a.actions.memory?.entries.some(m=>m.dual))
        if(a.actions.dual!==undefined){
            const d=a.actions.dual
            requireValid(a.name==='kirido' && a.active && a.health>0 && !!d && Number.isFinite(d.remaining) && d.remaining>0 && d.remaining<=dualDuration &&
                (d.second===undefined || (!!attack && attack.startFrame<6 && d.second!==a.id && validIds.has(d.second))))
        }
        const { fervorIndex } = a.actions
        if (fervorIndex !== undefined)
            requireValid(!!a.actions.fervor && count(fervorIndex) && fervorIndex <= (fire?.length ?? 0))
        if(a.actions.fervor!==undefined)
            requireValid((a.name==="godric"||a.name==="remulo") && validFervor(a.actions.fervor) &&
                (a.actions.fervor.phase!=="prayer" || !attack))
        if (chains)
            requireValid(
                a.name === "silvia" &&
                    chains.every(
                        (c) =>
                            validIds.has(c.target!) &&
                            [c.progress, c.remaining, c.multiplier].every(Number.isFinite) &&
                            c.progress >= 0 &&
                            c.progress <= 1 &&
                            c.remaining >= 0 &&
                            (!c.destination || inside(c.destination)),
                    ),
            )
        if (channel)
            requireValid(a.name === "dranho" && validIds.has(channel.target) && Number.isFinite(channel.elapsed) && channel.elapsed >= 0)
        if (fire)
            requireValid(
                fire.every(
                    (e) =>
                        validIds.has(e.user) &&
                        [e.duration, e.elapsed, e.speed, e.ratio].every(Number.isFinite) &&
                        e.duration > e.elapsed &&
                        e.elapsed >= 0,
                ),
            )
        if (nukes)
            requireValid(
                a.name === "rodolfo" &&
                    nukes.every(
                        (n) =>
                            inside(n) &&
                            [n.baseDamage, n.radius, n.elapsed].every(Number.isFinite) &&
                            n.elapsed >= 0 &&
                            typeof n.damaged === "boolean",
                    ),
            )
        if (a.form)
            requireValid(
                a.name === "helyna" &&
                    ["bear", "cat"].includes(a.form.form) &&
                    [a.form.remaining, a.form.rake, a.form.energy, a.form.rage].every(Number.isFinite) &&
                    a.form.remaining >= 0,
            )
        if (a.name === "abel" && a.actions.empowered !== undefined)
            requireValid(typeof a.actions.empowered === "boolean" && (!a.actions.empowered || a.active))
        if (a.actions.penance !== undefined) {
            const { frame, accumulator } = a.actions.penance
            requireValid(owners.get(a.id) === "abel" && a.name === "abel" && a.active && a.health > 0 && !a.actions.attack &&
                Number.isInteger(frame) && frame >= 0 && frame < 7 && Number.isFinite(accumulator) && Math.abs(accumulator) <= 1000 / 12)
        }
        if (a.actions.harvestPose !== undefined)
            requireValid(owners.get(a.id) === "bolor" && a.name === "bolor" && a.active && a.health > 0 &&
                !a.actions.attack && validHarvestPose(a.actions.harvestPose))
        if (a.actions.spores !== undefined)
            requireValid(owners.get(a.id)==="bolor" && a.name==="bolor" &&
                validSpores(a.actions.spores,id=>!owners.has(id) && s.actors.some(t=>t.id===id && !t.summon && t.active && t.health>0)))
        if (a.actions.brood)
            requireValid(
                a.name === "antonio" &&
                    a.actions.brood.eggs.every((e) => validIds.has(e.target!) && count(e.count)) &&
                    a.actions.brood.ants.every(
                        (t) => validIds.has(t.target!) && inside(t) && [t.angle, t.tick, t.elapsed].every(Number.isFinite),
                    ),
            )
        if (gas)
            requireValid(
                a.name === "saulo" &&
                    [gas.emit, gas.pulse, gas.boost ?? 0].every((n) => Number.isFinite(n) && n >= 0) &&
                    gas.clouds.every((c) => inside(c) && Number.isFinite(c.age) && c.age >= 0),
            )
        if (storm)
            requireValid(
                a.name === "jacrost" && Number.isFinite(storm.elapsed) && storm.elapsed >= 0 && typeof storm.impacted === "boolean",
            )
        if (a.actions.pumpkins)
            requireValid(
                a.name === "skeleton_pyromancer" &&
                    a.actions.pumpkins.every((p) => inside(p) && Number.isFinite(p.elapsed) && p.elapsed >= 0),
            )
        if (heals)
            requireValid(
                heals.every(
                    (h) =>
                        validIds.has(h.user) &&
                        [h.value, h.duration, h.tickRate, h.totalTimePassed, h.timeSinceLastTick].every(Number.isFinite) &&
                        h.tickRate > 0 &&
                        h.duration > h.totalTimePassed,
                ),
            )
        if (step)
            requireValid(
                ["fandral", "dracula", "rukia", "helyna", "chichi", "skeleton_assassin"].includes(a.name) &&
                    inside(step.end) &&
                    validIds.has(step.target!) &&
                    validIds.has(step.original!) &&
                    count(step.count) &&
                    Number.isFinite(step.remaining) &&
                    step.remaining > 0,
            )
        if (lava !== undefined) requireValid(a.name === "ragnaros" && Number.isFinite(lava) && lava >= 0)
        if (aegis)
            requireValid(
                a.name === "edno" &&
                    inside(aegis) &&
                    ["left", "right", "up", "down"].includes(aegis.facing) &&
                    count(aegis.roll) &&
                    aegis.roll >= 1 &&
                    aegis.roll <= 4 &&
                    Number.isFinite(aegis.shield) &&
                    Number.isFinite(aegis.age) &&
                    aegis.age >= 0,
            )
        if (slash)
            requireValid(
                a.name === "fandral" &&
                    slash.progress >= 0 &&
                    slash.progress <= 1 &&
                    Number.isFinite(slash.multiplier) &&
                    Object.values(slash.bounds).every(Number.isFinite),
            )
        if (waves)
            requireValid(
                a.name === "ymir" &&
                    waves.every((w) => inside(w) && w.progress >= 0 && w.progress <= 1 && w.hit.every((k) => validIds.has(k))),
            )
        if (winds)
            requireValid(
                a.name === "iago" &&
                    winds.every(
                        (w) => inside(w) && [w.travelled, w.angle, w.damage].every(Number.isFinite) && w.hit.every((k) => validIds.has(k)),
                    ),
            )
        if (a.actions.frost !== undefined) {
            const enemy = (id: string) => id === "king" || enemies.some((u) => u.id === id) || (validIds.has(id) && /^(guard|king|half):/.test(id))
            requireValid(
                a.name === "arthas" &&
                    Array.isArray(a.actions.frost) &&
                    a.actions.frost.every(
                        (f) =>
                            inside(f) &&
                            enemy(f.target) &&
                            Array.isArray(f.hit) &&
                            unique(f.hit) &&
                            f.hit.every(enemy) &&
                            Number.isFinite(f.rotation) &&
                            Number.isFinite(f.damage) &&
                            f.damage >= 0 &&
                            [0.5, 1.4].includes(f.scaleFactor) &&
                            count(f.clock.remaining) &&
                            f.clock.remaining > 0 &&
                            f.clock.remaining <= frostStrikeClock.frames &&
                            f.clock.accumulator >= 0 &&
                            f.clock.accumulator <= frostStrikeClock.frameMs &&
                            Number.isFinite(f.clock.accumulator),
                    ),
            )
        }
        requireValid(
            ["left", "right", "up", "down"].includes(a.facing) &&
                (!a.bases || (a.bases.baseMaxHealth > 0 && [a.bases.baseMaxHealth, a.bases.baseAbilityPower, a.bases.baseAttackDamage].every(Number.isFinite))),
        )
        if (attack)
            requireValid(
                typeof attack.key === "string" &&
                    count(attack.startFrame) &&
                    count(attack.impact) &&
                    Number.isFinite(attack.frameRate) &&
                    attack.frameRate > 0 &&
                    Number.isFinite(attack.nextTick) &&
                    Number.isFinite(attack.accumulator),
            )
        if (ray) requireValid(Number.isFinite(ray.remaining) && ray.remaining > 0 && Number.isFinite(ray.multiplier))
        if (follow) requireValid(Number.isFinite(follow.damage) && Number.isFinite(follow.remaining) && follow.remaining > 0)
        requireValid(
            freezes.every((f) => Number.isFinite(f.remaining) && f.remaining > 0) &&
                burns.every(
                    (b) =>
                        [b.tickRate, b.tickDamage, b.duration, b.totalTimePassed, b.timeSinceLastTick].every(Number.isFinite) &&
                        (b.derived===undefined||typeof b.derived==="boolean")&&
                        (b.silk===undefined||b.silk===true&&weaver(b.user)&&b.damageType==="poison"&&b.tickRate===1000&&
                            [3000,5000].includes(b.duration)&&b.tickDamage>=0&&b.totalTimePassed>=0&&b.totalTimePassed<b.duration&&
                            b.timeSinceLastTick>=0&&b.timeSinceLastTick<1000)&&
                        b.tickRate > 0,
                ),
        )
    }
    const sources = new Set(["king", ...chests, ...enemies.map((u) => u.id)])
    requireValid(
        unique(rewarded) &&
            rewarded.every((id) => sources.has(id)) &&
            unique(market.opened) &&
            market.opened.every((id) => chests.includes(id) && rewarded.includes(id)),
    )
    requireValid(
        unique(market.ground.map((d) => d.id)) &&
            market.ground.every(
                (d) =>
                    /^drop:p?\d+$/.test(d.id) &&
                    walkable(d) &&
                    (d.kind === "item" || (d.kind === "gold" && count(d.amount) && d.amount > 0 &&
                        (d.source === undefined || ['common','strong','chest','treasure'].includes(d.source)))),
            ),
    )
    for (const item of [...queue, ...market.ground.flatMap((d) => (d.kind === "item" ? [d.item] : []))])
        restore({ version: 1, players: [{ playerId: "ground", gold: 0, inventory: [item], equipped: [] }] }, catalog, seen)
    const keys = new Set([...catalog.components(), ...catalog.completed(), "healthpotion"])
    requireValid(
        unique(market.offers.map((o) => o.id)) &&
            market.offers.every(
                (o) =>
                    keys.has(o.key) &&
                    count(o.price) &&
                    o.price > 0 &&
                    typeof o.sold === "boolean" &&
                    (o.remaining === undefined || count(o.remaining)),
            ),
    )
    const { phase, boss } = s.expedition,
        t = boss.strike
    const seats = new Set(save.seats.map((s) => s.hero)),
        vote = s.expedition.vote
    // Counted companions may have left since the floor or boss was materialized.
    for (const group of [s.expedition.floorGroup, s.expedition.bossGroup]) {
        if (group === undefined) continue
        requireValid(Array.isArray(group.humans) && Array.isArray(group.npcs) &&
            group.humans.length > 0 && group.humans.length <= humanLimit &&
            group.humans.length + group.npcs.length <= capacity &&
            unique(group.humans) && group.humans.every(hero => seats.has(hero)) &&
            new Set(group.npcs).size === group.npcs.length && group.npcs.every(id => count(id) && id > 0))
    }
    requireValid(
        s.expedition.channels.every(
            (c) =>
                seats.has(c.from) && seats.has(c.to) && c.from !== c.to && inside(c.point) && Number.isFinite(c.elapsed) && c.elapsed >= 0,
        ),
    )
    if (vote)
        requireValid(
            Number.isFinite(vote.remaining) &&
                vote.remaining >= 0 &&
                unique(vote.all) &&
                unique(vote.ready) &&
                vote.all.every((h) => seats.has(h)) &&
                vote.ready.every((h) => vote.all.includes(h)),
        )
    requireValid(
        ["explore", "battle", "won"].includes(phase) &&
            count(boss.index) &&
            typeof boss.enraged === 'boolean' &&
            Number.isFinite(boss.cooldown) &&
            (phase === "won") === rewarded.includes("king"),
    )
    if (t)
        requireValid(
            phase === "battle" &&
                count(t.kind) &&
                [t.angle,t.duration,t.radius,t.length].every(Number.isFinite) && t.radius > 0 && t.length >= 0 &&
                t.kind < pattern.length &&
                t.preparation === pattern[t.kind].preparation &&
                (t.preparation === 'aegis' ? Number.isFinite(t.aegis) && t.aegis! >= 0 : t.aegis === undefined) &&
                (!t.name||t.name===pattern[t.kind].name)&&
                (!t.shape||t.shape===pattern[t.kind].shape)&&
                !!t.lanes===laned(pattern[t.kind])&&
                (!t.lanes||(t.lanes.length>0&&t.lanes.length<=6&&t.lanes.every(l=>!l.lanes&&inside(l.origin)&&l.points.length===1&&l.points.every(inside)&&l.shape==='strip'&&Number.isFinite(l.angle)&&l.radius>0&&l.length>0)))&&
                t.remaining > 0 &&
                t.remaining <= t.duration &&
                inside(t.origin) &&
                t.points.length > 0 &&
                t.points.every(inside),
        )
    const speciesWarning = (name: string, w: NonNullable<typeof boss.species>["warning"]) =>
        !w ||
        (phase === "battle" &&
            (w.landing === undefined || (name === 'abyssal_crawler' && walkable(w.landing))) &&
            ['kobold_raider','drake','kobold_bomber','solar_construct','celestial_sentinel','abyssal_crawler','void_watcher',"infernal_brute", "wraith", "forest_wolf", "forest_spider", "ice_elemental", "skeleton_cryomancer"].includes(name) &&
            w.shape === (['infernal_brute','celestial_sentinel'].includes(name) ? 'cone' : ['drake','kobold_raider','solar_construct','forest_wolf','abyssal_crawler'].includes(name) ? "strip" : "circles") && w.points.length === 1 && w.points.every(inside) &&
            inside(w.origin) && w.remaining > 0 && w.remaining <= w.duration && !w.lanes &&
            [w.angle, w.duration, w.radius, w.length].every(Number.isFinite) && w.radius > 0)
    if (boss.species?.warning)
        requireValid(plan.monster === s.actors.find((a) => a.id === "king")?.name && speciesWarning(plan.monster, boss.species.warning))
    // A summon's species ability (the Cryomancer's Nevasca) resumes with its own warning and cooldown.
    for (const a of s.actors) {
        const sp = a.minion?.species
        if (sp) requireValid(Number.isFinite(sp.cooldown) && sp.cooldown >= 0 && speciesWarning(a.name, sp.warning))
    }
    if (boss.damage !== undefined) requireValid(Number.isFinite(boss.damage) && boss.damage >= 0)
}
import { validActions } from "./AdventureA09Validation"
const laned = (a: ReturnType<typeof bossPattern>[number]) => a.shape === "strip" && !!a.layout
