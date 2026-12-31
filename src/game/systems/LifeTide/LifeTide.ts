import type { Creature } from "../../creature/Creature"
import type { Neryssa } from "../../creature/classes/Neryssa"
import { lifeTideImpactCount, lifeTidePower, tide } from "../../creature/classes/NeryssaAbility"
import { LifeTideFx, LifeTideImpactFx } from "../../fx/LifeTideFx"
import { Lifetime } from "../../tools/Lifetime"
import { combatDelta } from "../CombatClock"
import { bodyExtentsOf } from "../Movement/ArenaBounds"
import { isFreeLanding } from "../MonsterAttacks/TowerStrikePlacement"
import {
    advanceLifeTide,
    lifeTideNextSide,
    lifeTidePushDestination,
    lifeTideSpawnPoint,
    lowestHealthRatioTarget,
    type Region,
} from "./LifeTideRules"

export type TideState = {
    id: number
    x: number
    y: number
    angle: number
    elapsed: number
    total: number
    done: number
    multiplier: number
    zone: Region
}

export class LifeTide {
    private life = new Lifetime()
    private fx: LifeTideFx
    get offensive() {
        return lifeTideNextSide(this.state.done)
    }
    static zone(owner: Creature): Region {
        const scene = owner.scene
        if (scene.tideArea) return scene.tideArea.region(owner)
        const { left, top, right, bottom } = scene.arenaBounds
        return { x: left, y: top, width: right - left, height: bottom - top }
    }
    private static eligible(owner: Creature, target: Creature, zone: Region, offensive: boolean, from?: TideState, tracked = false) {
        return (
            target.active &&
            target.health > 0 &&
            target.maxHealth > 0 &&
            target.canBeTargeted &&
            !(offensive && target.isInvulnerable) &&
            (owner.scene.tideArea?.eligible(owner, target, zone, offensive, from, tracked) ?? true)
        )
    }
    static pick(owner: Creature, zone: Region, offensive = true, from?: TideState) {
        const group = offensive ? owner.getEnemyTeam() : owner.team
        return lowestHealthRatioTarget(group.getChildren(true, true), (t) => this.eligible(owner, t, zone, offensive, from))
    }
    static launch(owner: Neryssa, multiplier: number) {
        const zone = this.zone(owner),
            target = this.pick(owner, zone)
        if (!target) return false
        const roll = Phaser.Math.RND.frac()
        let point = lifeTideSpawnPoint(zone, roll, tide.margin)
        if (owner.control) {
            for (let i = 0; i < 16; i++) {
                const choice = (roll + i / 16) % 1
                if (owner.control.clearLine(lifeTideSpawnPoint(zone, choice, -1), target)) {
                    point = lifeTideSpawnPoint(zone, choice, tide.margin)
                    break
                }
            }
        }
        new LifeTide(
            owner,
            {
                ...point,
                zone,
                angle: Math.atan2(target.y - point.y, target.x - point.x),
                id: ++owner.serial,
                total: lifeTideImpactCount(owner.abilityPower, owner.baseAbilityPower),
                done: 0,
                multiplier,
                elapsed: 0,
            },
            target,
        )
        return true
    }
    constructor(
        readonly owner: Neryssa,
        readonly state: TideState,
        public target?: Creature,
    ) {
        const scene = owner.scene
        owner.serial = Math.max(owner.serial, state.id)
        owner.currents.add(this)
        scene.events.emit("tide-count")
        this.fx = new LifeTideFx(scene)
        const dispose = () => this.life.dispose()
        this.life.add(() => {
            owner.currents.delete(this)
            this.fx.destroy()
            scene.events.emit("tide-count")
        })
        this.life.add(scene.onRoundDispose(dispose))
        this.life.once(owner, "destroy", dispose)
        this.life.once(scene.events, "shutdown", dispose)
        this.life.on(scene.events, "gamestate", () => {
            if (scene.state !== "fighting") dispose()
        })
        this.life.on(scene.events, "postupdate", () => this.tick())
    }
    snapshot(ids: Map<Creature, string>) {
        return { ...this.state, target: this.target && ids.get(this.target) }
    }
    private tick() {
        const { owner: u, state: s } = this,
            scene = u.scene
        if (!scene || scene.state !== "fighting") return this.life.dispose()
        const delta = combatDelta(scene)
        if (delta <= 0) return
        if (!this.target || !LifeTide.eligible(u, this.target, s.zone, this.offensive, s, true)) {
            this.target = LifeTide.pick(u, s.zone, this.offensive, s)
            if (!this.target) return this.life.dispose()
        }
        const step = advanceLifeTide(
            s,
            this.target,
            tide.speed * (1 + s.done * tide.acceleration),
            delta,
            tide.minimumMs - s.elapsed,
        )
        s.x = step.x
        s.y = step.y
        s.angle = step.angle
        s.elapsed += delta
        this.fx.draw({ ...step, offensive: this.offensive })
        if (!step.arrived) return
        const offensive = this.offensive,
            victim = this.target
        s.done++
        s.elapsed = 0
        this.target = undefined
        this.impact(victim, offensive)
        if (this.life.disposed) return
        if (s.done < s.total) this.target = LifeTide.pick(u, s.zone, this.offensive, s)
        if (!this.target) this.life.dispose()
    }
    private impact(v: Creature, offensive: boolean) {
        const { owner: u, state: s } = this
        const power = lifeTidePower(u.abilityPower, offensive, s.multiplier)
        const { value, crit } = offensive ? u.calculateDamage(power, false, v) : u.calculateDamage(power)
        const fx = new LifeTideImpactFx(u.scene, v, offensive ? "burst" : "bubble")
        u.scene.events.emit("tide-impact", u, s.id, v, offensive)
        u.scene.events.emit("tide-count")
        u.scene.audioDirector?.emit(offensive ? "fateSplash" : "frostShield", v, u, false, v)
        if (!offensive) {
            v.gainShield(value, { healer: u, source: u.abilityName })
            return
        }
        v.takeDamage(value, u, "cold", crit, true, u.abilityName)
        if (!v.active && v.health <= 0) fx.markLethal()
        if (this.life.disposed || !v.active || v.health <= 0 || v.frozen || v.rooted || v.moveLocked || v.isInvulnerable) return
        const occupied = [u.team, u.getEnemyTeam()]
            .flatMap((team) => team.getChildren(true, true))
            .filter((other) => other !== v && other.health > 0)
            .map((other) => ({ x: other.x, y: other.y, extents: bodyExtentsOf(other) }))
        const area = { bounds: u.scene.arenaBounds, occupied, spacing: 2 },
            body = bodyExtentsOf(v)
        const p = lifeTidePushDestination(
            v,
            s.angle,
            tide.push,
            (next) => u.control?.canPull?.(v, next) !== false && isFreeLanding(next, body, area),
        )
        if (!p) return
        const { x, y } = v.body.velocity
        v.teleportTo(p.x, p.y)
        v.setVelocity(x, y)
    }
}
