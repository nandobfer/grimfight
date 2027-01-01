import type {Creature} from '../creature/Creature'
import {kiridoVisuals} from './visual/EffectVisualRegistry'
import {showDamageText} from '../ui/DamageNumbers'

type Gesture = keyof typeof kiridoVisuals | 'sheathe'
export type BladeCue={kind:'blade';gesture:Gesture;angle:number;percent:number}
export function kiridoCue(u:Creature,gesture:Gesture,target?:Creature,percent=0){
    const angle=target?Math.atan2(target.y-u.y,target.x-u.x):0
    const cue:BladeCue={kind:'blade',gesture,angle,percent}
    if(u.control)u.scene.events.emit('adventure-result',u,cue)
    playBlade(u,cue)
}
export function validBlade(o:BladeCue){
    if(!Number.isFinite(o.angle)||Math.abs(o.angle)>Math.PI||typeof o.gesture!=='string'||!(o.gesture==='sheathe'||Object.prototype.hasOwnProperty.call(kiridoVisuals,o.gesture)))return false
    if(o.gesture==='parry'||o.gesture==='dual-parry')return o.percent%10===0 && o.percent>=(o.gesture==='parry'?10:20) && o.percent<=(o.gesture==='parry'?40:80)
    return o.percent===0
}
export function playBlade(u:Creature,{gesture,angle,percent}:BladeCue){
    const {scene}=u
    if(!u.visible||!scene?.textures?.exists?.('fx-kirido-awakening'))return
    const x=u.x,y=u.y-13*u.scaleY,scale=Math.abs(u.scaleX)
    if(gesture!=='sheathe'){
        const v=kiridoVisuals[gesture],dist=gesture.endsWith('slash')?20:percent?14:0
        const fx=scene.add.sprite(x+Math.cos(angle)*dist*scale,y+Math.sin(angle)*dist*scale,v.textureKey,v.firstFrame)
        scene.perRoundFx.add(fx)
        const key=v.createAnimation(fx)
        fx.setScale(.75*scale).setRotation(gesture==='dodge'?0:angle).setDepth(u.depth+2)
        fx.once('animationcomplete',()=>fx.destroy())
        fx.play(key)
    }
    if(percent||gesture==='dodge')showDamageText(scene,x,y-25*scale,percent?`PARRY ${percent}%`:'DODGE',{source:u,type:percent?'normal':'cold',duration:680,fixedDrift:14,baseScale:.86})
    if(gesture.endsWith('slash'))return
    // Independent silhouette: the actor's animation and Arcade body keep advancing.
    const dodge=gesture==='dodge',transition=gesture==='awakening'||gesture==='sheathe'
    const texture=transition?(gesture==='awakening'?'kirido':'kirido_dual'):u.texture.key
    const pose=scene.add.sprite(x,u.y,texture,u.frame.name).setOrigin(u.originX,u.originY).setScale(u.scaleX,u.scaleY).setDepth(u.depth+1)
    scene.perRoundFx.add(pose)
    if(dodge)pose.setTint(0x6cdfff).setAlpha(.75)
    if(transition)pose.play({key:`${texture}-casting-${u.facing}`,repeat:0,frameRate:26})
    else if(percent)pose.setFrame(`attacking1_${u.facing}_2`)
    const remove=()=>pose.destroy()
    const tween=scene.tweens.add({targets:pose,alpha:0,duration:transition?280:165,delay:transition?100:0,
        x:x+(dodge?15:0)*scale,onComplete:remove})
    const follow=()=>{if(!dodge)pose.setPosition(u.x,u.y);pose.setVisible(u.visible)}
    scene.events.on('postupdate',follow)
    u.once('destroy',remove);u.once('died',remove)
    pose.once('destroy',()=>{scene.events.off('postupdate',follow);u.off('destroy',remove);u.off('died',remove);tween.remove()})
}
