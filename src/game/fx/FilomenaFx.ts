import type {Creature} from "../creature/Creature"
import {FxSprite} from "./FxSprite"
import {silkVisuals} from "./visual/EffectVisualRegistry"
import {FilomenaCathedralFx} from "./FilomenaCathedralFx"
import {forms} from "../creature/classes/filomena/FilomenaRules"
import {combatNow} from "../systems/CombatClock"
import type {Game} from "../scenes/Game"

/** The last Tower kill synchronously clears round sprites. Only the floor survives briefly. */
export function finalCathedralOpening(scene:Game,origin:{x:number;y:number}){
    const floor=new FilomenaCathedralFx(scene,origin)
    const start=combatNow(scene)
    const dispose=()=>{
        scene.events.off("postupdate",draw)
        scene.events.off("shutdown",dispose)
        floor.destroy()
    }
    const draw=()=>{
        const elapsed=combatNow(scene)-start
        if(scene.state!=="idle"||elapsed>=850)return dispose()
        floor.draw(elapsed<500?forms[3].web-elapsed:850-elapsed,true)
    }
    scene.events.on("postupdate",draw)
    scene.events.once("shutdown",dispose)
    draw()
}

/** A lethal cast has only the opening sprite's lifetime; never register an empty damage link. */
export function finishCathedralOpening(unit:Creature,opening:FxSprite){
    const scene=unit.scene
    if(opening.lifecycle.isReleased||scene.usesBoard===false&&!scene.cathedralFloor)return
    const floor=new FilomenaCathedralFx(scene,{x:unit.x,y:unit.y})
    const start=combatNow(scene)
    opening.lifecycle.addDisposer(()=>floor.destroy())
    follow(unit,opening,()=>floor.draw(forms[3].web-(combatNow(scene)-start),unit.active&&unit.visible))
}

type Batch={callbacks:Set<()=>void>;release:()=>void}
const followers=new WeakMap<Creature["scene"],Batch>()
function follow(unit:Creature,fx:FxSprite,sync:()=>void){
    const scene=unit.scene
    let batch=followers.get(scene)
    if(!batch){
        const callbacks=new Set<()=>void>()
        const update=()=>{for(const callback of callbacks)callback()}
        const release=()=>{
            scene.events.off("postupdate",update)
            scene.events.off("shutdown",release)
            callbacks.clear()
            followers.delete(scene)
        }
        batch={callbacks,release}
        followers.set(scene,batch)
        scene.events.on("postupdate",update)
        scene.events.once("shutdown",release)
    }
    const {callbacks,release}=batch
    callbacks.add(sync)
    fx.lifecycle.addDisposer(()=>{
        if(callbacks.delete(sync)&&!callbacks.size)release()
    })
    sync()
}

export function silkFx(unit:Creature,id:Exclude<keyof typeof silkVisuals,"dart"|"spit">){
    const scene=unit.scene,key=silkVisuals[id].textureKey
    if(!unit.visible||!scene?.textures?.exists?.(key))return
    const fx=new FxSprite(scene,unit.x,unit.y,key,1)
    scene.perRoundFx.add(fx)
    if(id==="spread")return fx.setScale(128/44).setDepth(unit.depth-.2)
    const sync=()=>{
        if(!unit.scene||!unit.active||!unit.visible)return fx.destroy()
        fx.setScale(unit.scaleX,unit.scaleY).setDepth(unit.depth+.1)
            .setPosition(unit.x,unit.y-(id==="mark"?43:id==="root"?-15:4)*unit.scaleY)
    }
    follow(unit,fx,sync)
    return fx
}
