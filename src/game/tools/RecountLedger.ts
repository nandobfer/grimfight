import type { DamageType } from "../ui/DamageNumbers"

export type MeterType = "physical" | "magical" | "true"
export type HealType = "healed" | "shielded"

/** Minimal view of a unit the Recount needs; creatures satisfy it structurally. */
export interface RecountUnit {
    readonly id: string
    readonly name: string
    readonly level: number
}

export interface RecountUnitRef {
    readonly id: string
    readonly name: string
    readonly level: number
}

export interface DamageSourceSnapshot {
    readonly name: string
    readonly physical: number
    readonly magical: number
    readonly true: number
    readonly total: number
}

export interface HealingSourceSnapshot {
    readonly name: string
    readonly healed: number
    readonly shielded: number
    readonly total: number
}

export interface DamageMeterSnapshot {
    readonly character: RecountUnitRef
    readonly physical: number
    readonly magical: number
    readonly true: number
    readonly total: number
    readonly details: readonly DamageSourceSnapshot[]
}

export interface HealingMeterSnapshot {
    readonly character: RecountUnitRef
    readonly healed: number
    readonly shielded: number
    readonly total: number
    readonly details: readonly HealingSourceSnapshot[]
}

export interface RecountSnapshot {
    readonly revision: number
    readonly damage: readonly DamageMeterSnapshot[]
    readonly healing: readonly HealingMeterSnapshot[]
}

/** Same mapping the chart always used: true stays true, normal is physical, every other type is magical. */
export function damageMeterType(damageType: DamageType): MeterType {
    return damageType === "true" ? "true" : damageType === "normal" ? "physical" : "magical"
}

interface DamageSource {
    name: string
    physical: number
    magical: number
    true: number
    total: number
}

interface HealingSource {
    name: string
    healed: number
    shielded: number
    total: number
}

interface Row<Source, Snapshot> {
    unit: RecountUnit
    sources: Map<string, Source>
    /** Last snapshot built for this row; dropped whenever the row changes so unchanged rows keep their reference. */
    cached?: Snapshot
}

interface DamageRow extends Row<DamageSource, DamageMeterSnapshot> {
    physical: number
    magical: number
    true: number
    total: number
}

interface HealingRow extends Row<HealingSource, HealingMeterSnapshot> {
    healed: number
    shielded: number
    total: number
}

/**
 * Synchronous accounting of the player's damage, healing and shields per unit and per source.
 * Plotting only adds numbers and bumps `revision`; snapshots are built on demand.
 */
export class RecountLedger {
    private damage = new Map<string, DamageRow>()
    private healing = new Map<string, HealingRow>()
    private revisionValue = 0

    get revision() {
        return this.revisionValue
    }

    plotDamage(unit: RecountUnit, amount: number, meterType: MeterType, sourceName: string) {
        let row = this.damage.get(unit.id)
        if (!row) {
            row = this.createDamageRow(unit)
            this.damage.set(unit.id, row)
        }
        row.unit = unit
        row[meterType] += amount
        row.total = row.physical + row.magical + row.true

        let source = row.sources.get(sourceName)
        if (!source) {
            source = { name: sourceName, physical: 0, magical: 0, true: 0, total: 0 }
            row.sources.set(sourceName, source)
        }
        source[meterType] += amount
        source.total = source.physical + source.magical + source.true

        row.cached = undefined
        this.revisionValue++
    }

    plotHealing(unit: RecountUnit, amount: number, healType: HealType, sourceName: string) {
        let row = this.healing.get(unit.id)
        if (!row) {
            row = { unit, healed: 0, shielded: 0, total: 0, sources: new Map() }
            this.healing.set(unit.id, row)
        }
        row.unit = unit
        row[healType] += amount
        row.total = row.healed + row.shielded

        let source = row.sources.get(sourceName)
        if (!source) {
            source = { name: sourceName, healed: 0, shielded: 0, total: 0 }
            row.sources.set(sourceName, source)
        }
        source[healType] += amount
        source.total = source.healed + source.shielded

        row.cached = undefined
        this.revisionValue++
    }

    /** Clears every total and keeps one empty damage row per unit of the roster. */
    reset(roster: Iterable<RecountUnit> = []) {
        this.damage.clear()
        this.healing.clear()
        for (const unit of roster) {
            this.damage.set(unit.id, this.createDamageRow(unit))
        }
        this.revisionValue++
    }

    snapshot(): RecountSnapshot {
        const damage: DamageMeterSnapshot[] = []
        for (const row of this.damage.values()) {
            if (!row.cached || row.cached.character.level !== row.unit.level) {
                row.cached = {
                    character: unitRef(row.unit),
                    physical: row.physical,
                    magical: row.magical,
                    true: row.true,
                    total: row.total,
                    details: Array.from(row.sources.values(), (source) => ({ ...source })),
                }
            }
            damage.push(row.cached)
        }

        const healing: HealingMeterSnapshot[] = []
        for (const row of this.healing.values()) {
            if (!row.cached || row.cached.character.level !== row.unit.level) {
                row.cached = {
                    character: unitRef(row.unit),
                    healed: row.healed,
                    shielded: row.shielded,
                    total: row.total,
                    details: Array.from(row.sources.values(), (source) => ({ ...source })),
                }
            }
            healing.push(row.cached)
        }

        return { revision: this.revisionValue, damage, healing }
    }

    private createDamageRow(unit: RecountUnit): DamageRow {
        return { unit, physical: 0, magical: 0, true: 0, total: 0, sources: new Map() }
    }
}

function unitRef(unit: RecountUnit): RecountUnitRef {
    return { id: unit.id, name: unit.name, level: unit.level }
}
