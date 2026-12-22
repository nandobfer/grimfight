import { initialAppearance, resolveTheme, type ArenaAppearance } from "./ArenaThemeRegistry"
import type { Game } from "../../scenes/Game"
import type { Augment } from "../Augment/Augment"
import { RunPersistence } from "../Run/RunPersistence"
import { setRunStorageWritesSuspended } from "../../tools/RunStorage"
import { gameStorage } from "../../../platform/gameStorage"
import { ArenaGeometry } from "./ArenaGeometry"
import { ArenaDefinition } from "./ArenaDefinition"
import { classic } from "./ArenaPresets"
import { transition } from "./ArenaTransition"
import { arenaDemo } from "./ArenaDebugScenario"
import type { SavedEncounter } from "../Run/RunEncounter"

export interface EncounterReplay {
    seed: number
    limit: number
    random: string
    demo?: boolean
    /** Monster catalog of the replayed floor (a legacy floor keeps its catalog on the round trip). */
    catalog?: number
    /** The encounter built on the original floor: replaying it rebuilds the same monsters and items without any draw. */
    saved?: SavedEncounter
}

function captureChoices(game: Game) {
    // Both anvil offers already travel with progress, including their original IDs.
    const { floor, pendingAugments } = game.runProgression
    return {
        floor,
        augments: pendingAugments && {
            offers: pendingAugments.offers as readonly Augment[],
            rerolled: pendingAugments.rerolled,
        },
    }
}

type Choices = ReturnType<typeof captureChoices>

/** Phaser keeps this controller across scene.restart. No experimental key is stored in the browser. */
export class ArenaDebugSession {
    appearance = initialAppearance
    get restoreAppearance(){return this.original?.appearance??this.appearance}
    private original?: {
        geometry: ArenaGeometry
        appearance: ArenaAppearance
        random: string
        replay?: EncounterReplay
        speed: number
        progress: string | null
        choices: Choices
    }
    choices?: Choices
    private snapshot?: Record<string, string>
    private resumeRandom?: string
    geometry = new ArenaGeometry(classic)
    replay?: EncounterReplay
    changing = false
    zones = false
    get active() {
        return !!this.snapshot
    }

    private capture(game: Game, arena: ArenaGeometry) {
        const team = game.playerTeam
        const characters = transition(
            game.grid.geometry(),
            arena,
            team.getChildren().map((c) => c.getDto()),
            game.enemyTeam.getChildren().length,
        )
        return { characters, progress: game.getProgress(characters), bench: team.bench.characters, store: team.store.items }
    }

    private encode(data: object) {
        return Object.fromEntries(Object.entries(data).map(([k, v]) => [k, JSON.stringify(v)]))
    }

    checkpoint(game: Game) {
        if (!this.active) return
        this.snapshot = this.encode(this.capture(game, this.geometry))
        this.choices = captureChoices(game)
        this.replay = game.encounterReplay
        this.resumeRandom = Phaser.Math.RND.state()
    }

    assertReady(game: Game) {
        if (this.changing || !game.canPrepare() || game.isDebugSessionActive() || game.playerTeam.getChildren().some((c) => c.merging))
            throw new Error("Aguarde o fim da operação ou da luta.")
    }

    apply(game: Game, definition: ArenaDefinition | null, speed: number, demo = false, appearance = this.appearance, fatePreview = false) {
        this.assertReady(game)
        resolveTheme(appearance)
        if (!definition) {
            if (!this.original) return
            this.appearance = this.original.appearance
            const sameRun = this.original.progress === gameStorage().getItem("progress")
            this.snapshot = undefined
            this.geometry = this.original.geometry
            this.zones = false
            game.setManualGameSpeed(this.original.speed)
            this.resumeRandom = this.original.random
            this.replay = sameRun ? this.original.replay : undefined
            this.choices = sameRun ? this.original.choices : undefined
        } else {
            const arena = new ArenaGeometry(definition)
            if (demo && (definition.capacity.allies < 12 || definition.capacity.enemies < 9)) throw new Error("Selecione uma arena ampliada.")
            const scenario = demo ? arenaDemo(arena) : undefined
            const snapshot = this.encode(fatePreview ? { characters: [], bench: [], store: [] } : scenario ?? this.capture(game, arena))
            if (!this.original) {
                if (!game.saveRunBeforeArenaTest()) throw new Error("Não foi possível salvar a partida.")
                this.original = {
                    geometry: this.geometry,
                    appearance: this.appearance,
                    random: Phaser.Math.RND.state(),
                    speed,
                    replay: game.encounterReplay,
                    progress: gameStorage().getItem("progress"),
                    choices: captureChoices(game),
                }
            }
            this.choices = scenario || fatePreview ? undefined : captureChoices(game)
            this.snapshot = snapshot
            this.geometry = arena
            this.appearance = { ...appearance }
            if (scenario) Phaser.Math.RND.sow(["arena-demo"])
            this.resumeRandom = Phaser.Math.RND.state()
            this.replay = fatePreview ? {seed:146, limit:1, random:this.resumeRandom} : scenario ? { seed: scenario.seed, limit: 9, random: this.resumeRandom, demo: true } : game.encounterReplay
        }
        this.changing = true
        setRunStorageWritesSuspended(true)
        game.cancelPendingDrags()
        game.cancelItemDrags()
        game.scene.restart()
    }

    writer() {
        const data = this.snapshot
        if (!data) return new RunPersistence()
        return new RunPersistence(() => ({
            getItem: (key) => data[key] ?? null,
            setItem: (key, value) => {
                data[key] = value
            },
            removeItem: (key) => {
                delete data[key]
            },
        }))
    }

    ready() {
        if (this.resumeRandom) Phaser.Math.RND.state(this.resumeRandom)
        this.resumeRandom = undefined
        this.choices = undefined
        this.replay = undefined
        this.changing = false
        if (!this.active) this.original = undefined
    }

    dispose() {
        if (this.changing || !this.original) return
        Phaser.Math.RND.state(this.original.random)
        this.appearance = this.original.appearance
        this.geometry = this.original.geometry
        setRunStorageWritesSuspended(false)
        this.snapshot = undefined
        this.original = undefined
        this.choices = undefined
        this.zones = false
    }
}
