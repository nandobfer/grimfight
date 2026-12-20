import { themes } from '../systems/Arena/ArenaThemeRegistry'
import { Scene } from "phaser"
import { EventBus } from "../tools/EventBus"
import { CharacterRegistry } from "../creature/CharacterRegistry"
import { versionRuntimeAsset } from "../creature/visual/runtimeAssetUrl"
import { ItemRegistry } from "../systems/Items/ItemRegistry"
import { itemPath } from "../systems/Items/ItemIconLayout"
import { MonsterRegistry } from "../creature/monsters/MonsterRegistry"
import { EffectVisualRegistry } from "../fx/visual/EffectVisualRegistry"

export class Preloader extends Scene {
    constructor(private readonly destination = 'Game') {
        super("Preloader")
    }

    init() {
        this.failed = false
        this.load.once('loaderror', this.fail, this)
        this.load.on("progress", (progress: number) => {
            EventBus.emit("load-progress", progress)
        })

        this.load.on("complete", () => {
            EventBus.emit("load-complete")
        })
    }

    preload() {
        //  Load the assets for the game - Replace with your own assets
        this.load.setPath("assets")
        if(this.destination==='Adventure') {
            const id='dark-dungeon-adventure'
            this.load.atlas(id,versionRuntimeAsset(`arenas/${id}.png`),versionRuntimeAsset(`arenas/${id}.json`))
        }
        this.load.spritesheet('courtyard',versionRuntimeAsset('ui/courtyard.png'),{frameWidth:180,frameHeight:200})

        for (const { id } of themes) {
            this.load.atlas(id, versionRuntimeAsset(`arenas/${id}.png`), versionRuntimeAsset(`arenas/${id}.json`))
        }

        CharacterRegistry.preloadVisuals(this)
        MonsterRegistry.preloadVisuals(this)
        this.loadExtraSprites()
        EffectVisualRegistry.preload(this)
        this.loadParticles()
        this.loadItems()
    }

    private failed = false
    private fail() { this.failed = true }
    create() {
        this.load.off('loaderror', this.fail, this)
        if (this.failed) return void EventBus.emit('load-failed')
        this.scene.start(this.destination)
    }

    loadExtraSprites() {
        this.load.spritesheet("goldcoin", `gold.png`, { frameWidth: 60, frameHeight: 64 })
    }

    loadItems() {
        for (const entry of ItemRegistry.entries()) {
            this.load.image(`item-${entry}`, itemPath(entry))
        }
    }

    loadParticles() {
        this.load.image("blood", "particles/blood.png")

        this.textures.exists("parry") ||
            (() => {
                const g = this.add.graphics()
                g.fillStyle(0xffff00, 1)
                g.fillRect(0, 0, 50, 16)
                g.generateTexture("parry", 50, 16)
                g.destroy()
            })()
    }
}
