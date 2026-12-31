import type { Game } from "../../scenes/Game"
import type { Creature } from "../Creature"
import type { CreatureProfileOverrides } from "../CreatureProfile"
import type { CharacterSheet } from "../character/CharacterSheet"
import { CleaveCharacter } from "../character/CleaveCharacter"
import { attackVariantAt } from "../AttackVariant"
import { tile } from "../../systems/Adventure/Dungeon/DungeonGenerator"
import { during } from "../../systems/Audio/CombatAudio"
import { combatDelta } from "../../systems/CombatClock"
import { consumePeriodicTicks } from "../../tools/PeriodicTicks"
import { Lifetime } from "../../tools/Lifetime"
import { urielVisuals } from "../../fx/visual/EffectVisualRegistry"
import { UrielEffects } from "../../fx/UrielEffects"
import { UrielLighting } from "../../fx/UrielLighting"
import { FANDRAL_FLAME_SLASH_DURATION_MS, FANDRAL_FLAME_SLASH_IMPACT_PROGRESS } from "./FandralFlameSlash"
import { heatPeriod, heatRadius, sealPeriod, sealTicks, slamMs, solarDamage, type SolarArea, type SolarState } from "./UrielRules"

const fresh = (): SolarState => ({ sequence: 0, attacks: 0, heat: 0, seals: [] })
export class Uriel extends CleaveCharacter {
    static override readonly profile: CreatureProfileOverrides = {
        baseMaxHealth: 450,
        baseArmor: 15,
        baseAttackDamage: 40,
        baseAttackSpeed: 0.75,
        baseAttackRange: 1,
        baseMaxMana: 100,
        baseManaPerSecond: 10,
        abilityName: "Ira Celestial",
    }
    solar = fresh()
    private round?: Lifetime
    private effects?: UrielEffects
    occupants = 0
    constructor(scene: Game, id: string) {
        super(scene, "uriel", id)
        this.mana = 30
        if (scene.graphicsQuality && !("visualEmitter" in scene)) {
            const life = new Lifetime().bindTo(this, ["destroy"]).bindTo(scene.events, ["shutdown", "destroy"])
            const light = new UrielLighting(this)
            const idle = () => light.idle()
            const refresh = () => {
                scene.events.off("postupdate", idle)
                light.hide()
                if (scene.state === "idle" && !life.disposed) scene.events.on("postupdate", idle)
            }
            life.on(scene.events, "gamestate", refresh).on(this, "died", () => light.hide()).add(refresh)
            refresh()
        }
    }
    override reset() {
        super.reset()
        this.mana = Math.min(30, this.maxMana)
        this.resetUi()
    }
    override refreshStats() {
        const mana = this.scene.state === "fighting" && this.maxMana > 0 ? this.mana : 30
        super.refreshStats()
        this.mana = Math.min(this.maxMana, mana)
        this.resetUi()
    }
    get radius() {
        return heatRadius(this.scale / this.baseScale)
    }
    override abilitySheet() {
        return { ...super.abilitySheet(), sizeRatio: this.scale / this.baseScale }
    }
    static override describeAbility(s: CharacterSheet & { sizeRatio?: number }) {
        const r = heatRadius(s.sizeRatio)
        return `[primary.main:Celestial Cleave] A alabarda varre os inimigos à frente e causa [error.main:${Math.round(solarDamage.cut(s))} de dano físico] (${solarDamage.cut.ratios}).
[primary.main:Calor Radiante] A cada ${(heatPeriod / 1000).toLocaleString("pt-BR")} s, as asas incendeiam inimigos a até ${r.toFixed(2)} casas por [info.main:${Math.round(solarDamage.heat(s))} de fogo] (${solarDamage.heat.ratios}). O alcance cresce com Uriel.
[primary.main:Ira Celestial] Uriel crava a alabarda no chão e causa [info.main:${Math.round(solarDamage.wrath(s))} de dano sagrado] (${solarDamage.wrath.ratios}) em um raio de ${(2 * r).toFixed(2)} casas.
[primary.main:Solo Consagrado] A área arde por ${(sealPeriod * sealTicks) / 1000}s, causando [info.main:${Math.round(solarDamage.seal(s))} de fogo] (${solarDamage.seal.ratios}) a cada ${sealPeriod / 1000}s.`
    }
    override getAttackingAnimation() {
        return attackVariantAt(this.solar.attacks++)
    }
    override startAttack() {
        if (!this.manaLocked && this.mana === this.maxMana && this.canStartAbility() && this.control?.canCast() !== false) return
        super.startAttack()
    }
    protected override get frontalSweep() {
        return true
    }
    protected override reverseSweep() {
        return this.solar.attacks % 2 === 0
    }
    protected override sweepContactMs() {
        // The rig holds the first contact for two frames, the return cut for one.
        // Phaser emits animationupdate before subtracting the previous frame's tick.
        const overshoot = Math.max(0, this.anims.accumulator - this.anims.nextTick)
        const pose = this.anims.msPerFrame * (this.reverseSweep() ? 1 : 2) - overshoot
        const normalContact = (2 * Math.asin(Math.sqrt(FANDRAL_FLAME_SLASH_IMPACT_PROGRESS)) / Math.PI) * FANDRAL_FLAME_SLASH_DURATION_MS
        return pose < normalContact * 1.25 ? Math.max(1, pose / 2) : undefined
    }
    protected override cleaveDamage() {
        return solarDamage.cut(this)
    }
    protected override cleaveName() {
        return "Celestial Cleave"
    }
    protected override cleaveVisual() {
        return urielVisuals.cut
    }
    protected override sweepLight(sprite: Phaser.GameObjects.Sprite) {
        this.watch()
        return this.effects?.lighting.cut(sprite)
    }
    protected override cleaveSound() {
        return "solarContact" as const
    }
    override landAttack() {
        if (!this.active || this.frozen || this.health <= 0) return
        const victim = this.getValidTarget()
        if (victim) this.scene.audioDirector?.emit("solarSwing", this, this, false, victim)
        this.landBearCleave()
    }
    captureDissolutions() {
        return this.effects?.captureDissolutions()
    }
    private within(t: Creature, center: { x: number; y: number }, r: number) {
        const w = this.control ? tile : this.scene.grid.cellW,
            h = this.control ? tile : this.scene.grid.cellH
        return (
            t.active &&
            t.health > 0 &&
            t.canBeTargeted &&
            ((t.x - center.x) / w) ** 2 + ((t.y - center.y) / h) ** 2 <= r * r &&
            this.control?.clearLine(center, t) !== false
        )
    }
    private targets(center: { x: number; y: number }, r: number) {
        return this.getEnemyTeam()
            .getChildren(true, true)
            .filter((t) => this.within(t, center, r))
    }
    override canStartAbility() {
        return (
            this.active &&
            this.health > 0 &&
            !this.frozen &&
            !this.casting &&
            !this.attacking &&
            this.scene.state === "fighting" &&
            !this.scene.isAdventureReplica &&
            this.targets(this, this.radius * 2).length > 0
        )
    }
    override castAbility(multiplier = 1) {
        if (!this.active || this.health <= 0 || !this.canStartAbility()) return false
        this.watch()
        const area = {
            id: ++this.solar.sequence,
            x: this.x,
            y: this.y,
            radius: this.radius * 2,
            elapsed: 0,
            holy: solarDamage.wrath(this) * multiplier,
            damage: solarDamage.seal(this) * multiplier,
        }
        this.begin(area)
        const victims = this.targets(area, area.radius)
        this.areaSound("solarWings", area, victims)
        return true
    }
    private begin(area: SolarArea) {
        this.solar.cast = area
        this.casting = this.moveLocked = true
        this.stopMoving()
        const frameMs = slamMs / 4
        this.play({
            key: `${this.getAnimationTextureName()}-casting-${this.facing}`,
            repeat: 0,
            startFrame: Math.floor(area.elapsed / frameMs),
        })
        this.anims.accumulator = area.elapsed % frameMs
    }
    override newTarget() {
        if (!this.casting) super.newTarget()
    }
    private interrupt = () => {
        if (!this.solar.cast) return
        this.solar.cast = undefined
        this.casting = this.moveLocked = false
    }
    private watch() {
        if (this.round) return
        const scene = this.scene
        const round = (this.round = new Lifetime().bindTo(this, ["destroy"]).bindTo(scene.events, ["gamestate", "shutdown", "destroy"]))
        this.effects = new UrielEffects(this)
        round.on(this, "frozen", this.interrupt).on(this, "died", () => {
            this.interrupt()
            this.solar.heat = this.occupants = 0
            this.effects?.hideAura()
        })
        let pendingMs = 0
        round.on(scene.events, "update", (_time: number, delta: number) => {
            if (scene.state !== "fighting" || scene.isAdventureReplica) return
            pendingMs += combatDelta(scene, delta)
        })
        round.on(scene.events, "visualEmitter" in scene ? "adventure-postphysics" : "postupdate", () => {
            const dt = pendingMs
            pendingMs = 0
            if (scene.state !== "fighting" || scene.isAdventureReplica) return
            this.advance(dt)
            this.effects?.sync(this.solar, this.occupants)
        })
        round.add(() => {
            this.interrupt()
            this.solar = fresh()
            this.occupants = 0
            this.effects?.dispose()
            this.effects = undefined
            this.round = undefined
        })
        round.add(scene.onRoundDispose(() => round.dispose()))
    }
    override selfUpdate(delta: number) {
        if (this.active && this.health > 0 && this.scene.state === "fighting" && !this.scene.isAdventureReplica) this.watch()
        super.selfUpdate(delta)
    }
    restoreSolar(saved: SolarState) {
        this.watch()
        this.solar = structuredClone(saved)
        if (this.solar.cast) {
            if (this.active && !this.frozen && this.health > 0) this.begin(this.solar.cast)
            else this.solar.cast = undefined
        }
    }
    private areaSound(cue: "solarWings" | "solarHeat" | "solarSeal", center: { x: number; y: number }, victims: Creature[]) {
        const audio = this.scene.audioDirector
        if (!audio) return
        const victim = victims.find(t => t.visible && audio.sees(t))
        if (!victim) return
        const point = cue === "solarSeal" && !audio.sees(center, cue) ? victim : center
        audio.emit(cue, point, this, false, victim, undefined, undefined, victims)
    }
    private pulse(center: { x: number; y: number }, r: number, value: number, source: "Calor Radiante" | "Solo Consagrado" | "Ira Celestial") {
        const victims = this.targets(center, r)
        const cue = source === "Calor Radiante" ? "solarHeat" : source === "Solo Consagrado" ? "solarSeal" : "solarWave"
        if (cue === "solarWave") this.scene.audioDirector?.emit(cue, center, this, false, undefined, undefined, undefined, victims)
        else this.areaSound(cue, center, victims)
        for (const t of victims) {
            if (!this.round || !t.active || t.health <= 0) continue
            during(this, { victim: t, defensesOnly: true }, () =>
                t.takeDamage(value, this, cue === "solarWave" ? "holy" : "fire", false, true, source),
            )
        }
    }
    private advance(dt: number) {
        if (dt <= 0) return
        const state = this.solar
        if (this.active && this.health > 0) {
            const heat = consumePeriodicTicks(state.heat, dt, heatPeriod)
            state.heat = heat.remainderMs
            for (let n = 0; n < heat.ticks && this.round && this.active; n++)
                this.pulse(this, this.radius, solarDamage.heat(this), "Calor Radiante")
            const team = this.getEnemyTeam(),
                radius = this.radius
            this.occupants = 0
            for (const t of team.getChildren()) if (this.within(t, this, radius)) this.occupants++
            if (team.minions) for (const t of team.minions.getChildren()) if (this.within(t, this, radius)) this.occupants++
        }
        if (!this.round) return
        const a = state.cast
        let overflow = 0
        if (a && (!this.active || this.health <= 0 || this.frozen)) this.interrupt()
        else if (a && (a.elapsed += dt) >= slamMs) {
            overflow = a.elapsed - slamMs
            this.interrupt()
            a.elapsed = 0
            state.seals.push(a)
            this.scene.audioDirector?.emit("solarStrike", a, this)
            this.pulse(a, a.radius, a.holy, "Ira Celestial")
        }
        for (let i = state.seals.length - 1; i >= 0 && this.round; i--) {
            const seal = state.seals[i]
            const before = consumePeriodicTicks(0, seal.elapsed, sealPeriod)
            const elapsed = consumePeriodicTicks(before.remainderMs, seal === a ? overflow : dt, sealPeriod)
            const count = Math.min(sealTicks, before.ticks + elapsed.ticks)
            seal.elapsed = count * sealPeriod + elapsed.remainderMs
            for (let n = before.ticks; n < count && this.round; n++) this.pulse(seal, seal.radius, seal.damage, "Solo Consagrado")
            if (count === sealTicks && this.round) {
                state.seals.splice(i, 1)
                this.scene.audioDirector?.emit("solarAsh", seal, this)
                this.effects?.end(seal)
            }
        }
    }
}
