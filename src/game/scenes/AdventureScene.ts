import Phaser from "phaser"
import { Game } from "./Game"
import { CharacterRegistry } from "../creature/CharacterRegistry"
import { MonsterRegistry } from "../creature/monsters/MonsterRegistry"
import { PlayerTeam } from "../creature/character/PlayerTeam"
import { EnemyTeam } from "../creature/monsters/EnemyTeam"
import type { Creature } from "../creature/Creature"
import { EventBus } from "../tools/EventBus"
import { clearDamagePool } from "../ui/DamageNumbers"
import { CombatProximity } from "../systems/Movement/CombatProximity"
import { RunPersistence } from "../systems/Run/RunPersistence"
import { initialAppearance } from "../systems/Arena/ArenaThemeRegistry"
import { AdventureEncounter } from "../systems/Adventure/AdventureEncounter"
import { AdventureInput } from "../systems/Adventure/AdventureInput"
import { AdventureController, TrainingEnemy } from "../systems/Adventure/AdventureController"
import { cameraView } from "../systems/Adventure/AdventureProjection"
import { freeSpawn } from "../systems/Adventure/AdventureGeometry"
import { training, type Pilot, type AdventureView, type Rect } from "../systems/Adventure/AdventureTypes"
import { cover, entry, floor, formation, room } from "../systems/Adventure/TrainingRoom"

const rangeStyle = { width: 1, color: 0xffda88, alpha: 0.25, depth: -1.2 }

export class AdventureScene extends Game {
    override get usesBoard() {
        return false
    }
    override get arena() {
        return room
    }
    override get appearance() {
        return initialAppearance
    }
    private readonly memory = new Map<string, string>()
    private readonly writer = new RunPersistence(() => ({
        getItem: (key) => this.memory.get(key) ?? null,
        setItem: (key, value) => this.memory.set(key, value),
        removeItem: (key) => this.memory.delete(key),
    }))
    override get runPersistence() {
        return this.writer
    }
    private attempt = 0
    private encounter: AdventureEncounter
    private controls: AdventureInput
    private controller: AdventureController
    private hero: Creature
    private view?: Rect
    private marker: Phaser.GameObjects.Graphics
    private rangeRing: Phaser.GameObjects.Graphics
    private drawnRange?: number
    private previous?: AdventureView

    constructor(private pilot: Pilot) {
        super(undefined, "Adventure")
    }

    override create() {
        this.sceneBindingsDisposed = false
        this.state = "idle"
        this.view = this.previous = undefined
        this.encounter = new AdventureEncounter(`training-${++this.attempt}`, "local")
        this.installPhysicsTiming()
        this.installCombatClock()
        this.installPhysicsProgress()
        this.installPhysicsRate()
        this.installTweenClockResync()
        this.combatProximity = new CombatProximity({
            currentFrame: () => this.game.loop.frame,
            forEachCombatant: (visit) => this.forEachCombatant(visit),
        })
        this.camera = this.cameras.main
        this.createLight()
        this.lights.setAmbientColor(0xdad4cf)
        this.createGraphicsQuality()
        this.createBackground()
        this.buildCover()
        this.connectGraphicsQuality()
        this.perRoundFx = this.add.group()
        this.projectiles = this.add.group()
        this.playerTeam = new PlayerTeam(this, true)
        this.enemyTeam = new EnemyTeam(this, true)
        this.configurePhysics()
        const hero = CharacterRegistry.create(this.pilot, this, this.encounter.id + ":hero")
        this.hero = hero
        this.playerTeam.addCombatant(hero)
        hero.levelUpTo(training.level)
        this.spawn(hero, entry.x, entry.y)
        this.controller = new AdventureController(hero, this.encounter, cover)
        hero.control = this.controller
        for (const [index, [name, x, y]] of formation.entries()) {
            const enemy = MonsterRegistry.create(name, this)
            enemy.id = this.encounter.id + ":enemy:" + index
            this.enemyTeam.add(enemy)
            this.spawn(enemy, x, y)
            enemy.control = new TrainingEnemy(enemy, this.encounter, cover, hero)
        }
        this.marker = this.add.graphics().setDepth(-0.1)
        this.rangeRing = this.add.graphics().setDepth(rangeStyle.depth)
        this.drawnRange = undefined
        this.controls = new AdventureInput(this.game.canvas, this.encounter, this.toggle, this.restart)
        this.syncIndicators()
        this.events.on(Phaser.Scenes.Events.POST_UPDATE, this.syncIndicators)
        this.state = "fighting"
        this.events.emit("gamestate", this.state)
        this.sample()
        this.events.on("preupdate", this.sample)
        this.events.once("shutdown", this.cleanup)
        this.events.once("destroy", this.cleanup)
        EventBus.on("adventure-toggle", this.toggle)
        EventBus.on("adventure-restart", this.restart)
        EventBus.on("adventure-query", this.query)
        this.publish()
        EventBus.emit("current-scene-ready", this)
        EventBus.emit("game-ready", this)
    }

    private spawn(unit: Creature, x: number, y: number) {
        unit.refreshStats()
        unit.teleportTo(x, y)
        if (!freeSpawn(unit.body, floor, cover)) throw Error(`Posição inválida: ${unit.id}`)
    }

    private buildCover() {
        for (const { x, y, width, height } of cover) {
            this.walls
                .create(x + width / 2, y + height / 2)
                .setDisplaySize(width, height)
                .setVisible(false)
                .refreshBody()
            this.add
                .rectangle(x - 4, y + 6, width + 8, height, 0x040208, 0.8)
                .setOrigin(0)
                .setDepth(-1)
            this.add.rectangle(x, y, width, height).setOrigin(0).setStrokeStyle(2, 0xab9574, 0.6).setDepth(-0.4)
            const vertical = height > width,
                count = vertical ? 2 : 3
            const w = vertical ? width : width / count,
                h = vertical ? height / count : height
            for (let i = 0; i < count; i++) {
                this.add
                    .image(x + (vertical ? 0 : i * w), y + (vertical ? i * h : 0), this.appearance.theme, (vertical ? "w" : "n") + (i + 1))
                    .setOrigin(0)
                    .setDisplaySize(w, h)
                    .setDepth(-0.5)
                    .setPipeline("Light2D")
            }
        }
    }

    private sample = () => {
        if (this.encounter.phase !== "playing") return
        const c = this.camera
        const frame = cameraView(
            this.hero,
            { x: room.width, y: room.height },
            { x: c.width, y: c.height },
            training.halfLife,
            this.combatClock.frameDeltaMs,
            this.view,
        )
        this.view = frame
        c.setZoom(frame.zoom).centerOn(frame.x + frame.width / 2, frame.y + frame.height / 2)
        this.controls.sample(this.hero, frame)
        this.controller.prepare(frame, this.pilot)
    }

    // Arcade commits the sprite position in postupdate. The effective range
    // already includes any character scaling, so the ring stays at world scale.
    private syncIndicators = () => {
        this.drawMarkers()
        const hero = this.hero
        const visible = this.encounter.phase === "playing" && hero.active && hero.health > 0
        this.rangeRing.setVisible(visible)
        if (!visible) return
        this.rangeRing.setPosition(hero.x, hero.y)
        const radius = hero.calculateAttackRange()
        if (radius === this.drawnRange) return
        this.drawnRange = radius
        this.rangeRing.clear().lineStyle(rangeStyle.width, rangeStyle.color, rangeStyle.alpha).strokeCircle(0, 0, radius)
    }

    override update() {
        this.publish()
    }

    private drawMarkers() {
        const u = this.hero,
            t = u.target,
            cmd = this.encounter.command,
            p = this.controls.cursor
        const g = this.marker.clear()
        if (t?.active && t.health > 0) g.lineStyle(2, 0xff7642).strokeEllipse(t.x, t.y + 10, 48, 19)
        if (p && cmd && (cmd.aimX || cmd.aimY)) {
            g.lineStyle(2, 0xffda88, 0.95).lineBetween(u.x + cmd.aimX * 23, u.y + cmd.aimY * 23, u.x + cmd.aimX * 37, u.y + cmd.aimY * 37)
            g.lineStyle(1, 0xffffff).strokeCircle(p.x, p.y, 6)
        }
    }

    private query = () => this.publish(true)
    private publish = (force = false) => {
        const u = this.hero
        const snapshot: AdventureView = {
            phase: this.encounter.phase,
            hero: this.pilot,
            hp: Math.max(0, Math.ceil(u.health)),
            max: Math.ceil(u.maxHealth),
            shield: Math.ceil(u.shield),
            mana: Math.floor(u.mana),
            capacity: u.maxMana,
            ability: u.abilityName,
            remaining: this.enemyTeam.countActive(),
        }
        for (const k in snapshot) {
            const key = k as keyof AdventureView
            if (force || snapshot[key] !== this.previous?.[key]) {
                this.previous = snapshot
                EventBus.emit("adventure-view", snapshot)
                break
            }
        }
    }
    private toggle = () => {
        if (this.state !== "fighting") return
        this.controls.clear()
        this.hero.stopMoving()
        this.encounter.toggle()
        this.syncIndicators()
        if (this.encounter.phase === "paused") this.scene.pause()
        else this.scene.resume()
        this.publish()
    }
    override finishRound() {
        if (this.state !== "fighting") return
        this.state = "idle"
        this.encounter.finish(this.hero.active)
        this.syncIndicators()
        this.controls.clear()
        // A lethal cast can still construct its area FX after takeDamage returns.
        // Finish the current call stack before releasing effects and pausing.
        const attempt = this.encounter
        queueMicrotask(() => {
            if (this.sceneBindingsDisposed || attempt !== this.encounter) return
            this.changeState("idle")
            this.disposeRoundResources()
            this.scene.pause()
            this.publish()
        })
    }
    private restart = () => {
        if (this.encounter.phase === "playing" || this.sceneBindingsDisposed) return
        this.cleanup()
        this.scene.restart()
    }
    private cleanup = () => {
        this.state = "idle"
        clearDamagePool(this)
        this.controls.dispose()
        this.events.off("preupdate", this.sample)
        this.events.off(Phaser.Scenes.Events.POST_UPDATE, this.syncIndicators)
        this.rangeRing.destroy()
        this.events.off("shutdown", this.cleanup)
        this.events.off("destroy", this.cleanup)
        EventBus.off("adventure-toggle", this.toggle)
        EventBus.off("adventure-restart", this.restart)
        EventBus.off("adventure-query", this.query)
        this.disposeSceneBindings()
    }
}
