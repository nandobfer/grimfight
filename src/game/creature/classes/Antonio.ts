import { afterParry } from "../components/BasicAttackDefense"
import { Game } from "../../scenes/Game"
import { AntonioInfestationFx } from "../../fx/AntonioInfestationFx"
import { AntonioAntlingFx } from "../../fx/AntonioAntlingFx"
import { Lifetime } from "../../tools/Lifetime"
import { DungeonNavigation } from "../../systems/Adventure/Dungeon/DungeonNavigation"
import type { Point } from "../../systems/Adventure/AdventureTypes"
import { consumePeriodicTicks } from "../../tools/PeriodicTicks"
import { Character } from "../character/Character"
import { Creature } from "../Creature"
import { follow,signal } from "../../systems/Audio/PoisonAbilityAudio"
import {
    ANTONIO_ANT_DURATION_MS,
    ANTONIO_ANT_TICK_AD_RATIO,
    ANTONIO_ANT_TICK_AP_RATIO,
    ANTONIO_ANT_TICK_RATE_MS,
    ANTONIO_EXTRA_EGG_ON_CAST,
    calculateAntonioAntTickDamage,
    calculateAntonioEggsPerHit,
    calculateAntonioHealPerEgg,
    countAntonioAnts,
} from "./AntonioAnts"
import type { CreatureProfileOverrides } from "../CreatureProfile"
import type { CharacterSheet } from "../character/CharacterSheet"

interface EggState {
    eggs: number
    removeListeners: () => void
}

const antSpeed = 260
const antTurnLerp = 0.2
const antBody = { left: 1, right: 1, top: 1, bottom: 1 }

class AntonioAntling {
    readonly visual: AntonioAntlingFx
    x: number
    y: number
    private readonly stopAudio:()=>void
    private angle: number
    private elapsed = 0
    private tickElapsed = 0
    private cleaned = false
    private route?: ReturnType<DungeonNavigation["route"]>
    private goal = -1
    private readonly nav?: DungeonNavigation

    constructor(
        private readonly scene: Game,
        private readonly owner: Antonio,
        private readonly target: Creature,
        x: number,
        y: number,
        index: number,
        brood:object
    ) {
        if (owner.control && "nav" in scene && scene.nav instanceof DungeonNavigation) this.nav = scene.nav
        this.x = x
        this.y = y
        this.angle = Phaser.Math.Angle.Between(x, y, target.x, target.y)
        this.visual = new AntonioAntlingFx(scene, x, y, this.angle, owner.depth + 10, index)
        this.stopAudio=follow(owner,"swarm",brood,this,this.visual.sprite,target)
    }

    snapshot(ids:Map<Creature,string>){
        return {target:ids.get(this.target),x:this.x,y:this.y,angle:this.angle,elapsed:this.elapsed,tick:this.tickElapsed}
    }
    restore(s:ReturnType<AntonioAntling['snapshot']>){
        this.angle=s.angle
        this.elapsed=s.elapsed
        this.tickElapsed=s.tick
    }
    get isCleaned(): boolean {
        return this.cleaned
    }

    update(delta: number): void {
        if (this.cleaned) return

        if (!this.owner.active || !this.target.active || this.scene.state !== "fighting") {
            this.cleanup()
            return
        }

        this.elapsed += delta
        if (this.elapsed >= ANTONIO_ANT_DURATION_MS) {
            this.cleanup()
            return
        }

        const from = { x: this.x, y: this.y }
        const goal = this.waypoint(from)
        const targetAngle = Phaser.Math.Angle.Between(this.x, this.y, goal.x, goal.y)
        this.angle = Phaser.Math.Angle.RotateTo(this.angle, targetAngle, antTurnLerp)

        const distance = Phaser.Math.Distance.Between(this.x, this.y, goal.x, goal.y)
        const step = Math.min((antSpeed * delta) / 1000, distance)
        const direction = this.owner.control ? targetAngle : this.angle
        const next = { x: this.x + Math.cos(direction) * step, y: this.y + Math.sin(direction) * step }
        if (this.owner.control?.clearLine(from, next) !== false) {
            this.x = next.x
            this.y = next.y
        }

        const { ticks, remainderMs } = consumePeriodicTicks(this.tickElapsed, delta, ANTONIO_ANT_TICK_RATE_MS)
        this.tickElapsed = remainderMs
        for (let pulse = 0; pulse < ticks && !this.cleaned; pulse++) {
            this.tick()
        }
        if (this.cleaned) return

        this.visual.update(this.x, this.y, this.angle)
    }

    private waypoint(from: Point): Point {
        const nav = this.nav
        if (!nav || nav.clear(from, this.target, antBody)) {
            this.route = undefined
            return this.target
        }
        const cell = nav.cell(this.target)
        if (!this.route || this.goal !== cell || this.route.revision !== nav.geo.revision) {
            this.goal = cell
            this.route = nav.route(from, this.target, antBody)
        }
        const path = this.route.path
        while (path.length && Math.hypot(path[0].x - from.x, path[0].y - from.y) < 0.001) path.shift()
        return path[0] ?? from
    }

    cleanup(): void {
        if (this.cleaned) return
        this.cleaned = true

        this.visual.destroy()
        this.stopAudio()
    }

    private tick(): void {
        if (!this.target.active || !this.owner.active || this.scene.state !== "fighting") return
        if (this.owner.control && (Math.hypot(this.x - this.target.x, this.y - this.target.y) > 1 ||
            !this.owner.control.clearLine({ x: this.x, y: this.y }, this.target))) return

        const { value, crit } = this.owner.calculateDamage(calculateAntonioAntTickDamage(this.owner.attackDamage, this.owner.abilityPower))
        this.target.takeDamage(value, this.owner, "poison", crit, true, this.owner.abilityName)
    }
}

export class Antonio extends Character {
    static override readonly profile: CreatureProfileOverrides = {
        baseAttackSpeed: 1,
        baseAttackDamage: 22,
        baseAttackRange: 1,
        baseMaxHealth: 500,
        baseArmor: 10,
        baseSpeed: 115,
        baseMaxMana: 50,
        baseManaPerSecond: 8,
        baseManaPerAttack: 10,
        baseCritChance: 10,
        baseAbilityPower: 50,
        abilityName: "Enxame Devorador",
    }

    private readonly eggs = new Map<Creature, EggState>()
    private infestation?: AntonioInfestationFx
    private round?: Lifetime
    private readonly antlings: AntonioAntling[] = []

    constructor(scene: Game, id: string) {
        super(scene, "antonio", id)
    }

    private bindRound() {
        if (this.round) return
        const round = new Lifetime()
        this.round = round
        round.add(this.scene.onRoundDispose(this.clearBrood))
        round.once(this.scene.events, "shutdown", this.clearBrood)
        round.on(this.scene.events, "gamestate", (state: string) => {
            if (state === "idle") this.clearBrood()
        })
        // Inactive members skip Group.preUpdate. Preserve the suspended state for revival.
        round.on(this, "died", this.suspend)
        round.on(this, "revived", this.resumeBrood)
    }

    private readonly suspend = () => {
        this.infestation?.destroy()
        this.infestation = undefined
        for (const ant of this.antlings) ant.visual.setVisible(false)
    }

    private readonly resumeBrood = () => this.restoreBrood()
    private restoreBrood(){
        for (const [target, state] of this.eggs) this.showEggs(target, state.eggs)
        for (const ant of this.antlings) ant.visual.setVisible(true)
    }

    private showEggs(target: Creature, count: number) {
        if (!this.active) return
        this.infestation ??= new AntonioInfestationFx(this.scene)
        this.infestation.show(target, count)
    }

    private readonly clearBrood = () => this.releaseBrood()
    private releaseBrood(){
        this.round?.dispose()
        this.round = undefined
        this.clearAnts()
        this.clearEggs()
        this.infestation?.destroy()
        this.infestation = undefined
    }

    static override describeAbility(sheet: CharacterSheet): string {
        const antTickDamage = Math.round(calculateAntonioAntTickDamage(sheet.attackDamage, sheet.abilityPower))
        const healPerEgg = Math.round(calculateAntonioHealPerEgg(sheet.maxHealth, 1))

        return `Passiva: cada ataque básico injeta [primary.main:ovos de formiga] no alvo atingido. Acertos críticos injetam mais ovos, de acordo com o multiplicador de crítico.

Ativa: morde o alvo, injetando um ovo extra antes de chocar a ninhada. Consome todos os ovos, cura [success.main:${healPerEgg} por ovo (vida máxima)] e invoca uma formiguinha por ovo consumido. As formiguinhas duram alguns segundos, perseguem o alvo e causam [info.main:${antTickDamage} de veneno por tick] ([error.main:${Math.round(
            ANTONIO_ANT_TICK_AD_RATIO * 100
        )}% AD] + [info.main:${Math.round(ANTONIO_ANT_TICK_AP_RATIO * 100)}% AP]).`
    }

    override landAttack(): void {
        const target = this.target
        const defense = target?.active && this.combat.canLandAttack(target) ? target.defendBasicHit?.(this) : undefined
        if (defense?.kind === "dodge") return
        if (!target?.active || !this.active || !this.beginBasicHit(target)) return

        const { value, crit } = this.calculateDamage(this.attackDamage)
        target.takeDamage(afterParry(value, defense), this, "normal", crit, true, "Attack", "basic-attack")
        this.onHit(target)

        this.addEggs(target, calculateAntonioEggsPerHit(crit, this.critDamageMultiplier),true)
    }

    override castAbility(multiplier = 1): boolean | void {
        const target = this.target
        if (!target?.active || !target.canBeTargeted || !this.active) return false

        this.casting = true
        this.playCastingAnimation()

        this.addEggs(target, ANTONIO_EXTRA_EGG_ON_CAST)
        const eggs = this.consumeEggs(target)

        this.heal(calculateAntonioHealPerEgg(this.maxHealth, eggs, multiplier), { healer: this, source: this.abilityName })
        this.spawnAnts(target, countAntonioAnts(eggs))

        this.casting = false
    }

    override refreshStats(): void {
        super.refreshStats()
        this.clearBrood()
    }

    override update(time: number, delta: number): void {
        super.update(time, delta)

        if (this.scene.state === "idle" || !this.active) {
            this.clearBrood()
        }

        this.updateAnts(delta)
    }

    override destroy(fromScene?: boolean): void {
        this.clearBrood()

        super.destroy(fromScene)
    }

    private playCastingAnimation(): void {
        const key = `${this.getAnimationTextureName()}-casting-${this.facing}`
        this.play({ key, frameRate: 14, repeat: 0 }, true)
    }

    brood(ids:Map<Creature,string>){
        const eggs=Array.from(this.eggs,([target,s])=>({target:ids.get(target),count:s.eggs})).filter(e=>e.target)
        const ants=this.antlings.filter(a=>!a.isCleaned).map(a=>a.snapshot(ids)).filter(a=>a.target)
        return {eggs,ants}
    }
    resumeBroodState(s:ReturnType<Antonio['brood']>,units:Map<string,Creature>){
        this.bindRound()
        for(const e of s.eggs){const t=units.get(e.target!);if(t)this.addEggs(t,e.count)}
        const broods=new Map<string,object>()
        for(const [index,a] of s.ants.entries()){
            const t=units.get(a.target!)
            if(!t?.active)continue
            const group=`${a.target}:${a.elapsed}`
            if(!broods.has(group)) broods.set(group,{})
            const ant=new AntonioAntling(this.scene,this,t,a.x,a.y,index,broods.get(group)!)
            ant.restore(a)
            this.antlings.push(ant)
        }
        if(!this.active)this.suspend()
    }
    private spawnAnts(target: Creature, count: number): void {
        const brood={}
        if(count) signal(this,"hatch",target,target,brood)
        for (let index = 0; index < count; index++) {
            const x = this.x + Phaser.Math.FloatBetween(-10, 10)
            const y = this.y + Phaser.Math.FloatBetween(-6, 6)
            const start = this.control?.clearLine(this, { x, y }) === false ? this : { x, y }
            this.antlings.push(new AntonioAntling(this.scene, this, target, start.x, start.y, index,brood))
        }
    }

    private updateAnts(delta: number): void {
        if (this.antlings.length === 0) return

        for (const ant of this.antlings) {
            ant.update(delta)
        }

        for (let index = this.antlings.length - 1; index >= 0; index--) {
            if (this.antlings[index].isCleaned) {
                this.antlings.splice(index, 1)
            }
        }
    }

    private clearAnts(): void {
        for (const ant of this.antlings) {
            ant.cleanup()
        }
        this.antlings.length = 0
    }

    private addEggs(target: Creature, count: number,announce=false): void {
        if (count <= 0 || !target.active) return
        if(announce) signal(this,"eggPlant",target,target)
        this.bindRound()

        const existing = this.eggs.get(target)
        if (existing) {
            existing.eggs += count
            this.showEggs(target, existing.eggs)
            return
        }

        const removeState = () => this.removeEggState(target)
        const state: EggState = {
            eggs: count,
            removeListeners: () => {
                target.off("died", removeState)
                target.off("destroy", removeState)
            },
        }

        target.once("died", removeState)
        target.once("destroy", removeState)
        this.eggs.set(target, state)
        this.showEggs(target, count)
    }

    private removeEggState(target: Creature, hatch = false): void {
        const state = this.eggs.get(target)
        if (!state) return

        state.removeListeners()
        this.eggs.delete(target)
        this.infestation?.remove(target, hatch)
    }

    private consumeEggs(target: Creature): number {
        const state = this.eggs.get(target)
        if (!state) return 0

        const count = state.eggs
        this.removeEggState(target, true)
        return count
    }

    private clearEggs(): void {
        for (const state of this.eggs.values()) {
            state.removeListeners()
        }
        this.eggs.clear()
    }
}
