import type {Creature} from '../creature/Creature'
import {shadowVisuals} from './visual/EffectVisualRegistry'

export function shadowMark(scene:Phaser.Scene,data:{boss:boolean;quality:string}){
    return scene.add.text(0,0,data.boss?'♛':data.quality==='Comum'?'◆':data.quality==='Elite'?'◆◆':'♕',
        {fontSize:data.boss?'18px':'12px',color:'#e3b1ff',stroke:'#2d0649',strokeThickness:3}).setOrigin(.5)
}

/** Presentation only: the peer never materializes a combat army. */
export const peerCrownSize=new WeakMap<Creature,number>()

/** Drawn in both renderers. Only redraw when the number of bound shadows changes. */
export function monarchCrown(u:Creature){
    const scene=u.scene
    if(!scene?.textures?.exists?.('fx-serginho-crown'))return
    const crown=scene.add.graphics()
    let previous=-1
    const follow=()=>{
        const count=peerCrownSize.get(u)??u.army?.field.size??0
        crown.setVisible(!!count&&u.visible&&u.active&&!u.army?.form.bonus)
        if(!crown.visible)return
        crown.setPosition(u.x,u.y-45*u.scaleY).setDepth(u.depth+3)
        if(previous===count)return
        previous=count
        crown.clear()
        const extent=1-1/(1+count)
        crown.lineStyle(1.6,0xd395ff,extent)
        for(const sign of [-1,1]){
            crown.beginPath()
            crown.moveTo(sign*9,-5)
            crown.lineTo(sign*7,1)
            crown.lineTo(sign*(1-extent)*7,1)
            crown.lineTo(sign*(1-extent)*7,-6*extent)
            crown.strokePath()
        }
    }
    scene.events.on('postupdate',follow)
    u.once('destroy',()=>{scene.events.off('postupdate',follow);crown.destroy()})
}

export function shadowFx(u:Creature,name:string,destination?:Creature){
    return shadowFxAt(u.scene,u,name,destination)
}

export function shadowFxAt(scene:Creature['scene'],u:Pick<Creature,'x'|'y'|'depth'|'visible'>,name:string,destination?:Pick<Creature,'x'|'y'>,lifetime:'round'|'scene'='round'){
    const v=shadowVisuals.get(name)
    if(!v||!scene?.textures?.exists?.(v.textureKey)||!u.visible)return
    const sprite=scene.add.sprite(u.x,u.y-16,v.textureKey,v.firstFrame).setDepth(u.depth+3)
    if(lifetime==='round')scene.perRoundFx.add(sprite)
    else {
        const stop=()=>sprite.destroy()
        scene.events.once('shutdown',stop)
        sprite.once('destroy',()=>scene.events.off('shutdown',stop))
    }
    if(destination){
        const tween=scene.tweens.add({targets:sprite,x:destination.x,y:destination.y-16,duration:440})
        sprite.once('destroy',()=>tween.remove())
    }
    sprite.once('animationcomplete',()=>sprite.destroy())
    sprite.play(v.createAnimation(sprite))
    return sprite
}
