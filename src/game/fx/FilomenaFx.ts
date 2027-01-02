import type {Creature} from "../creature/Creature"
import {FxSprite} from "./FxSprite"
import {silkVisuals} from "./visual/EffectVisualRegistry"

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
