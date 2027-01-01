import type { Silvano } from "../Silvano"
import { confirmedCell, cellToCenter } from "../../character/BoardPlacement"
import { formationFor, confirmedFormation, type Formation } from "../../character/BeastPlacement"
import { GuardianBear, PredatorWolf, OmenRaven, type WildBeast } from "./WildBeast"
import { resolveSpawn } from "../../../systems/Movement/Spawn"
import type { AdventureEquipment } from "../../../systems/Adventure/Economy/AdventureEquipment"

const species = { front: GuardianBear, middle: PredatorWolf, back: OmenRaven }
export class WildBond {
    formation?: Formation
    beasts: WildBeast[] = []
    boss = false
    seat?: string
    private wasEngaged = false
    constructor(readonly master: Silvano) {}
    clear() {
        for (const u of this.beasts.splice(0)) if (u.scene) u.destroy()
    }
    remember() {
        this.formation = confirmedFormation(this.master.scene.grid.geometry(), this.beasts)
    }
    deploy() {
        const m = this.master,
            g = m.scene.grid.geometry(),
            center = confirmedCell(g, m.boardX, m.boardY)
        if (!center) return false
        const formation = formationFor(
            g,
            m.team.getChildren(true).filter((u) => u.master !== m),
            center,
            this.formation,
        )
        if (!formation) return false
        this.formation = formation
        const Kind = species[m.getPlacement() ?? "front"]
        if (this.beasts.some((u) => !u.scene || !(u instanceof Kind))) this.clear()
        formation.forEach((cell, i) => {
            const u = this.beasts[i] ?? this.create(i)
            m.team.placeAt(u, cellToCenter(g, cell))
        })
        this.sync()
        return true
    }
    create(slot: number, point?: { x: number; y: number }, name?: string, spent?: readonly string[]) {
        const m = this.master,
            Kind =
                name === "pastor_bear"
                    ? GuardianBear
                    : name === "pastor_wolf"
                      ? PredatorWolf
                      : name === "pastor_raven"
                        ? OmenRaven
                        : species[m.getPlacement() ?? "front"]
        const u = new Kind(m, slot)
        this.beasts.push(u)
        m.team.minions.add(u)
        // Group membership controls occupancy and defeat; modifiers come from the owner's team.
        u.team = m.team
        if (m.control) {
            m.scene.events.emit("adventure-summon", u)
            const p = point ?? resolveSpawn(u, { x: m.x + (slot ? 40 : -40), y: m.y })
            if (!p) throw Error("Sem posição para a fera")
            u.teleportTo(p.x, p.y)
        }
        u.inherit(undefined, spent)
        return u
    }
    sync(gear?: AdventureEquipment) {
        for (const u of this.beasts) if (u.scene) u.inherit(gear)
    }
    get engaged() {
        return this.boss || this.master.adventureCombat?.fighting || this.beasts.some((u) =>
            u.adventureCombat?.fighting || (u.active && u instanceof OmenRaven && u.phase !== "orbit"))
    }
    resumeCombat(boss: boolean) {
        // A checkpoint can capture expired clocks one frame before explore clears grief.
        this.boss = boss
        this.wasEngaged = this.engaged
        if (!this.wasEngaged) for (const u of this.beasts) if (u.mourning) u.calm()
    }
    explore(boss: boolean, gear: AdventureEquipment) {
        this.boss = boss
        const m = this.master
        const engaged = this.engaged
        const leaving = this.wasEngaged && !engaged
        this.wasEngaged = engaged
        if (this.wasEngaged && this.beasts.length) return
        if (leaving) for (const u of this.beasts) if (u.scene) u.calm()
        if (!m.active || m.health <= 0) return
        const Kind = species[m.stance ?? "front"]
        if (this.beasts.length === 2 && this.beasts.every((u) => u.active && u instanceof Kind)) {
            return
        }
        for (const u of [...this.beasts]) {
            if (!u.scene || !u.active || !(u instanceof Kind)) {
                this.beasts.splice(this.beasts.indexOf(u), 1)
                if (u.scene) u.destroy()
            }
        }
        for (let i = 0; i < 2; i++) if (!this.beasts.some((u) => u.slot === i)) this.create(i).inherit(gear)
    }
    mourn() {
        const voice = this.beasts.find((u) => u.active && u.health > 0 && !u.mourning)
        if (voice) voice.scene.audioDirector?.emit("packGrief", voice, voice)
        for (const u of this.beasts) if (u.active && u.health > 0) u.mourn()
    }
}
