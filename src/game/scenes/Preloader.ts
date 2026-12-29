import { coin, heartPath, skullPath } from "../ui/CounterAssets"
import { characterPortraitPath } from '../creature/visual/CreatureRigCatalog'
import { pilots } from '../systems/Adventure/AdventureTypes'
import { companions } from '../systems/Adventure/Party/AdventureRecruitment'
import { themes } from '../systems/Arena/ArenaThemeRegistry'
import { Scene } from "phaser"
import { EventBus } from "../tools/EventBus"
import { CharacterRegistry } from "../creature/CharacterRegistry"
import { versionRuntimeAsset } from "../creature/visual/runtimeAssetUrl"
import { ItemRegistry } from "../systems/Items/ItemRegistry"
import { itemPath } from "../systems/Items/ItemIconLayout"
import { MonsterRegistry } from "../creature/monsters/MonsterRegistry"
import { EffectVisualRegistry } from "../fx/visual/EffectVisualRegistry"
import { navigation } from "../systems/Audio/NavigationAudio"

export class Preloader extends Scene {
    constructor(private readonly destination = 'Game', private readonly dungeon='dark-dungeon') {
        super("Preloader")
    }

    init() {
        this.failed = false
        this.sweep=this.destination==="Game" || (this.destination==="Adventure" && this.dungeon==="dragons-lair")
            ? navigation.prepareSweep() : undefined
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
            this.load.image('hud-floor',versionRuntimeAsset(skullPath))
            this.load.image('hud-health',versionRuntimeAsset(heartPath))
            for(const name of new Set([...pilots,...companions])) this.load.image('hud-'+name,characterPortraitPath(name)!)
            this.load.image('item-healthpotion', itemPath('healthpotion'))
            const id=this.dungeon+'-adventure'
            for(const name of [this.dungeon,id])this.load.image(name+'-normal',versionRuntimeAsset(`arenas/${name}-normal.png`))
            this.load.atlas(id,versionRuntimeAsset(`arenas/${id}.png`),versionRuntimeAsset(`arenas/${id}.json`))
        }
        this.load.spritesheet('courtyard',versionRuntimeAsset('ui/courtyard.png'),{frameWidth:180,frameHeight:200})

        for (const { id } of themes) {
            this.load.atlas(id, versionRuntimeAsset(`arenas/${id}.png`), versionRuntimeAsset(`arenas/${id}.json`))
        }

        CharacterRegistry.preloadVisuals(this)
        MonsterRegistry.preloadVisuals(this,this.destination==='Adventure')
        this.loadExtraSprites()
        EffectVisualRegistry.preload(this)
        this.loadItems()
    }

    private failed = false
    private sweep?:Promise<void>
    private fail() { this.failed = true }
    create() {
        this.load.off('loaderror', this.fail, this)
        if (this.failed) return void EventBus.emit('load-failed')
        if(!this.sweep)return void this.scene.start(this.destination)
        // Only wait at launch, never during combat. A stalled device or network
        // must not hold the player on the loading screen indefinitely.
        let active=true
        const cancel=()=>{
            active=false
            clearTimeout(timer)
            this.events.off("shutdown",cancel)
            this.events.off("destroy",cancel)
        }
        const start=()=>{
            if(!active)return
            cancel()
            this.scene.start(this.destination)
        }
        const timer=setTimeout(start,5000)
        this.events.once("shutdown",cancel)
        this.events.once("destroy",cancel)
        void this.sweep.then(start,start)
    }

    loadExtraSprites() {
        if (!this.textures.exists(coin.key)) this.load.spritesheet(coin.key, versionRuntimeAsset(coin.path), { frameWidth: coin.size, frameHeight: coin.size })
    }

    loadItems() {
        for (const entry of ItemRegistry.entries()) {
            this.load.image(`item-${entry}`, itemPath(entry))
        }
    }
}
