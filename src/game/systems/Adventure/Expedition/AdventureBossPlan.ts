import { monsterNames, towerMonsters } from "../../../creature/monsters/MonsterRoster"
import type { RNG } from "../../../tools/RNG"
import type { Config } from "../Dungeon/DungeonGenerator"
import { dungeons, type DungeonTheme } from "../Dungeon/DungeonThemeRegistry"
import { stream } from "../Economy/AdventureStream"
import { bossComposition } from "./AdventureBalance"
import { bossCatalog, bossEntry, isBossAttackId, legacyAttacks, type BossAttackId, type BossCatalogEntry } from "./AdventureBossCatalog"
import { bossTitle } from "./AdventureBossNames"

/**
 * Serializable composition of one floor's boss. The host resolves it once per floor; the
 * entry checkpoint, the autosave, the guests and the HUD all read this same record.
 * `legacy` marks the fixed boss of a save written before procedural bosses existed.
 */
export type AdventureBossPlan = {
    version: 1
    monster: string
    attacks: BossAttackId[]
    primaryAttack: BossAttackId
    title: string
    legacy?: true
}

type Floor = Pick<Config, "theme" | "size" | "seed" | "floor">

/** Dungeon family, the theme's original boss and every Tower monster, in registry order. */
export function bossPool(theme: DungeonTheme): string[] {
    const allowed = new Set<string>([...dungeons[theme].family, dungeons[theme].boss, ...towerMonsters])
    return monsterNames.filter((name) => allowed.has(name))
}

function shuffled<T>(items: readonly T[], rng: RNG) {
    const out = [...items]
    for (let i = out.length - 1; i > 0; i--) {
        const j = rng.int(i + 1)
        ;[out[i], out[j]] = [out[j], out[i]]
    }
    return out
}
const at = (c: Floor, floor: number): Config => ({ theme: c.theme, size: c.size, seed: c.seed, floor })
const ranking = (c: Floor) => shuffled(bossPool(c.theme), stream(c, "boss:monster"))

/**
 * Odd floors take their first ranked species; even floors skip both odd neighbours. Any
 * floor resolves on its own, so a preview jump sees the same boss as a full expedition,
 * and two consecutive floors never repeat a species.
 */
function species(c: Floor, previous?: string) {
    const excluded = new Set<string>()
    const odd = (floor: number) => ranking(at(c, floor))[0]
    if (c.floor % 2 === 0) {
        if (c.floor > 1) excluded.add(odd(c.floor - 1))
        excluded.add(odd(c.floor + 1))
    }
    if (previous) {
        excluded.add(previous)
        // A legacy predecessor may push an odd floor off its natural pick: keep it off the next one too.
        if (c.floor % 2 === 1) excluded.add(species(at(c, c.floor + 1)))
    }
    return ranking(c).find((name) => !excluded.has(name))!
}

/** Chance that a floor's boss receives the full set of specials instead of the opening one. */
export function fullChance(floor: number) {
    const { rampFrom, rampTo } = bossComposition
    if (floor < rampFrom) return 0
    if (floor > rampTo) return 1
    return (floor - rampFrom + 1) / (rampTo - rampFrom + 2)
}

function weighted(candidates: readonly BossCatalogEntry[], theme: DungeonTheme, rng: RNG) {
    const weight = (e: BossCatalogEntry) => (e.theme === theme ? bossComposition.local : bossComposition.foreign)
    let r = rng.next() * candidates.reduce((sum, e) => sum + weight(e), 0)
    for (const e of candidates) if ((r -= weight(e)) < 0) return e
    return candidates[candidates.length - 1]
}

const a13Catalog = bossCatalog.filter(e => e.theme !== 'dragons-lair')
const previousCatalog = a13Catalog.filter(e => e.theme !== 'celestial-temple' && e.theme !== 'abyssal-void')

function specials(c: Floor) {
    const { opening, full } = bossComposition
    const chance = fullChance(c.floor)
    const total = chance >= 1 ? full : chance <= 0 ? opening : stream(c, "boss:count").next() < chance ? full : opening
    return Math.min(total, new Set(bossCatalog.filter((e) => e.role === "special").map((e) => e.shape)).size)
}

/** Deterministic boss of a floor. `previous` is the species actually faced on the floor above. */
export function bossPlan(c: Floor, previous?: string): AdventureBossPlan {
    const monster = species(c, previous)
    const picks = stream(c, "boss:attacks")
    // Preserve the existing pool (and seeded previews) of expeditions predating A13.
    const catalog = c.theme === 'dragons-lair' ? bossCatalog : c.theme === 'celestial-temple' || c.theme === 'abyssal-void' ? a13Catalog : previousCatalog
    const basic = weighted(catalog.filter((e) => e.role === "basic"), c.theme, picks)
    const chosen: BossCatalogEntry[] = []
    for (let n = specials(c); chosen.length < n; ) {
        const left = catalog.filter((e) => e.role === "special" && chosen.every((p) => p.shape !== e.shape))
        chosen.push(weighted(left, c.theme, picks))
    }
    const attacks = shuffled([basic, ...chosen], stream(c, "boss:order")).map((e) => e.id)
    const primaryAttack = attacks.find((id) => bossEntry(id).role === "special")!
    return { version: 1, monster, attacks, primaryAttack, title: bossTitle(monster, primaryAttack) }
}

/** The fixed boss of saves written before GRI-226, kept until the next descent. */
export function legacyBossPlan(theme: DungeonTheme): AdventureBossPlan {
    const attacks = legacyAttacks(theme)
    return { version: 1, monster: dungeons[theme].boss, attacks, primaryAttack: attacks[1], title: dungeons[theme].title, legacy: true }
}

export const bossPattern = (plan: AdventureBossPlan) => {
    const [first, ...rest] = plan.attacks.map((id) => bossEntry(id).attack)
    return [first, ...rest] as const
}

/** Structural validity of a plan for a floor. Never re-rolls: an invalid plan is rejected. */
export function validBossPlan(c: Floor, plan: unknown): plan is AdventureBossPlan {
    const p = plan as AdventureBossPlan
    if (!p || typeof p !== "object" || p.version !== 1 || typeof p.monster !== "string" || typeof p.title !== "string") return false
    if (!Array.isArray(p.attacks) || !p.attacks.every(isBossAttackId) || new Set(p.attacks).size !== p.attacks.length) return false
    if (p.legacy !== undefined) {
        const legacy = legacyBossPlan(c.theme)
        return p.legacy === true && JSON.stringify(p) === JSON.stringify(legacy)
    }
    const entries = p.attacks.map(bossEntry),
        special = entries.filter((e) => e.role === "special")
    const chance = fullChance(c.floor)
    return (
        bossPool(c.theme).includes(p.monster) &&
        (c.theme === 'dragons-lair' || entries.every(e => e.theme !== 'dragons-lair')) &&
        entries.filter((e) => e.role === "basic").length === 1 &&
        special.length >= bossComposition.opening &&
        special.length <= bossComposition.full &&
        (chance > 0 || special.length === bossComposition.opening) &&
        (chance < 1 || special.length === bossComposition.full) &&
        new Set(special.map((e) => e.shape)).size === special.length &&
        p.primaryAttack === special[0].id &&
        p.title === bossTitle(p.monster, p.primaryAttack)
    )
}

type Saved = { version: number; config: Config; boss?: AdventureBossPlan }
const sameFloor = (a: Floor, b: Floor) => a.theme === b.theme && a.size === b.size && a.seed === b.seed && a.floor === b.floor

/** The boss the host materializes for `config`, given the checkpoint it resumes from. */
export function floorBossPlan(saved: Saved | undefined, config: Floor): AdventureBossPlan {
    if (saved && sameFloor(saved.config, config)) {
        if (saved.boss) return saved.boss
        if (saved.version < 3) return legacyBossPlan(config.theme)
        throw Error("Chefe do andar ausente")
    }
    return bossPlan(config)
}
