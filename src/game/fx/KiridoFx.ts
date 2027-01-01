import type {Creature} from '../creature/Creature'
import {kiridoVisuals} from './visual/EffectVisualRegistry'
import {showDamageText} from '../ui/DamageNumbers'

type Gesture = keyof typeof kiridoVisuals | 'sheathe'
// Reliable events and full sync share an identity; generic shots never own these sprites.
const bladeSprites = new WeakSet<Phaser.GameObjects.Sprite>()
export const isBladeSprite = (sprite: Phaser.GameObjects.Sprite) => bladeSprites.has(sprite)
const transitions = new WeakMap<Creature, Phaser.GameObjects.Sprite>()
const yieldToCut = new WeakMap<Creature, () => void>()
export type BladeCue={kind:'blade';gesture:Gesture;angle:number;percent:number;id?:number}
type LiveBlade = {
    cue: BladeCue
    fx?: Phaser.GameObjects.Sprite
    pose?: Phaser.GameObjects.Sprite
    fade?: Phaser.Tweens.Tween
}
// Frames are one-based; zero means the layer has already ended.
type BladePhase = {cue:BladeCue;fx:number;pose:number;fade:number}
export type BladeSnapshot = {through:number;active:BladePhase[]}
const live = new WeakMap<Creature, Map<number,LiveBlade>>()
const sequence = new WeakMap<Creature,number>()

export function captureBlades(u:Creature):BladeSnapshot {
    const active:BladePhase[]=[]
    for(const {cue,fx,pose,fade} of live.get(u)?.values()??[]){
        active.push({cue,fx:fx?.anims.currentFrame?.index??0,
            pose:pose ? pose.anims.currentFrame?.index??1 : 0,fade:fade?.progress??0})
    }
    return {through:sequence.get(u)??0,active}
}

export function restoreBlades(u:Creature,snapshot:BladeSnapshot){
    if(!snapshot || !Number.isSafeInteger(snapshot.through) || snapshot.through<(sequence.get(u)??0) ||
        !Array.isArray(snapshot.active))return
    const present=new Set<number>()
    for(const phase of snapshot.active){
        if(!phase?.cue || !validBlade(phase.cue))continue
        const {cue,fx,pose,fade}=phase
        if(!cue.id || cue.id>snapshot.through || !Number.isInteger(fx) || fx<0 ||
            !Number.isInteger(pose) || pose<0 || pose>7 || !Number.isFinite(fade) || fade<0 || fade>1 ||
            (fx && (cue.gesture==='sheathe' || fx>kiridoVisuals[cue.gesture].atlas(u.scene.textures).clip.count)))continue
        present.add(cue.id)
        const existing=live.get(u)?.get(cue.id)
        if(existing){
            // Never restart a received gesture or rewind a guest that is already ahead.
            for(const layer of ['fx','pose'] as const){
                const sprite=existing[layer],index=phase[layer]
                if(!sprite)continue
                if(!index){sprite.destroy();continue}
                const anims=sprite.anims
                const frame=anims.currentAnim?.frames[index-1]
                if(frame && anims.currentFrame.index<index)anims.setCurrentFrame(frame)
            }
        }
        // A paused host may still be mid-transition after the guest finished.
        // Only recover the missing pose for a known ID, never its one-shot wave.
        if(cue.id>(sequence.get(u)??0))renderBlade(u,cue,phase)
        else if(pose && !existing?.pose && (cue.gesture==='awakening'||cue.gesture==='sheathe'))
            renderBlade(u,cue,{...phase,fx:0},existing)
    }
    for(const [id,entry] of live.get(u)??[]){
        if(present.has(id))continue
        entry.pose?.destroy()
        entry.fx?.destroy()
    }
    sequence.set(u,snapshot.through)
}
export function kiridoCue(u:Creature,gesture:Gesture,target?:Creature,percent=0){
    const angle=target?Math.atan2(target.y-u.y,target.x-u.x):0
    const cue:BladeCue={kind:'blade',gesture,angle,percent,id:(sequence.get(u)??0)+1}
    if(u.control)u.scene.events.emit('adventure-result',u,cue)
    playBlade(u,cue)
}
export function validBlade(o:BladeCue){
    if(o.kind!=='blade'||(o.id!==undefined&&(!Number.isSafeInteger(o.id)||o.id<=0)))return false
    if(!Number.isFinite(o.angle)||Math.abs(o.angle)>Math.PI||typeof o.gesture!=='string'||!(o.gesture==='sheathe'||Object.prototype.hasOwnProperty.call(kiridoVisuals,o.gesture)))return false
    if(o.gesture==='parry'||o.gesture==='dual-parry')return o.percent%10===0 && o.percent>=(o.gesture==='parry'?10:20) && o.percent<=(o.gesture==='parry'?40:80)
    return o.percent===0
}
export function playBlade(u:Creature,cue:BladeCue){
    const {id}=cue
    if(id!==undefined){
        if(id<=(sequence.get(u)??0))return
        sequence.set(u,id)
    }
    if(cue.gesture.endsWith('slash'))yieldToCut.get(u)?.()
    renderBlade(u,cue)
}
function renderBlade(u:Creature,cue:BladeCue,phase?:BladePhase,entry:LiveBlade={cue}){
    const {gesture,angle,percent,id}=cue
    const {scene}=u
    if(!u.visible||!scene?.textures?.exists?.('fx-kirido-awakening'))return
    const register=(layer:'fx'|'pose',sprite:Phaser.GameObjects.Sprite)=>{
        bladeSprites.add(sprite)
        scene.perRoundFx.add(sprite)
        if(!id)return
        const gestures=live.get(u)??new Map<number,LiveBlade>()
        live.set(u,gestures)
        gestures.set(id,entry)
        entry[layer]=sprite
        sprite.once('destroy',()=>{
            delete entry[layer]
            if(!entry.fx&&!entry.pose)gestures.delete(id)
        })
    }
    const x=u.x,y=u.y-13*u.scaleY,scale=Math.abs(u.scaleX)
    if(gesture!=='sheathe' && phase?.fx!==0){
        const v=kiridoVisuals[gesture],dist=gesture.endsWith('slash')?20:percent?14:0
        const fx=scene.add.sprite(x+Math.cos(angle)*dist*scale,y+Math.sin(angle)*dist*scale,v.textureKey,v.firstFrame)
        register('fx',fx)
        const key=v.createAnimation(fx)
        fx.setScale(.75*scale).setRotation(gesture==='dodge'?0:angle).setDepth(u.depth+2)
        fx.once('animationcomplete',()=>fx.destroy())
        fx.play(phase?{key,startFrame:phase.fx-1}:key)
    }
    if(!phase && (percent||gesture==='dodge'))showDamageText(scene,x,y-25*scale,percent?`PARRY ${percent}%`:'DODGE',{source:u,type:percent?'normal':'cold',duration:680,fixedDrift:14,baseScale:.86})
    if(gesture.endsWith('slash') || phase?.pose===0)return
    // Independent silhouette: the actor's animation and Arcade body keep advancing.
    const dodge=gesture==='dodge',transition=gesture==='awakening'||gesture==='sheathe'
    if (transition) transitions.get(u)?.destroy()
    else if (transitions.has(u)) return
    const texture=transition?(gesture==='awakening'?'kirido':'kirido_dual'):u.texture.key
    const pose=scene.add.sprite(x,u.y,texture,u.frame.name).setOrigin(u.originX,u.originY).setScale(u.scaleX,u.scaleY).setDepth(u.depth+1)
    register('pose',pose)
    let yielding=false
    const remove=()=>pose.destroy()
    const follow=()=>{
        if(!dodge)pose.setPosition(u.x,u.y)
        pose.setVisible(!yielding && u.visible && (transition || !transitions.has(u)))
    }
    scene.events.on('postupdate',follow)
    u.once('destroy',remove);u.once('died',remove)
    pose.once('destroy',()=>{scene.events.off('postupdate',follow);u.off('destroy',remove);u.off('died',remove)})
    if (transition) {
        // Preserve targeting, visibility checks and the actor's attack clock.
        const alpha = u.alpha
        transitions.set(u, pose)
        const resume=()=>{
            yielding=false
            pose.anims.timeScale=1
            u.setAlpha(0)
            follow()
        }
        yieldToCut.set(u,gesture==='sheathe'?()=>{
            if(yielding)return
            yielding=true
            pose.anims.timeScale=0
            pose.setVisible(false)
            u.setAlpha(alpha)
            scene.events.once('render',resume)
        }:remove)
        u.setAlpha(0)
        pose.setAlpha(alpha)
        u.once('disengaged',remove)
        scene.events.once('shutdown',remove)
        scene.events.once('gamestate',remove)
        pose.once('destroy',()=>{
            transitions.delete(u)
            yieldToCut.delete(u)
            scene.events.off('render',resume)
            if (u.alpha === 0) u.setAlpha(alpha)
            u.off('disengaged',remove)
            scene.events.off('shutdown',remove)
            scene.events.off('gamestate',remove)
        })
        pose.once('animationcomplete',remove)
        pose.play({key:`${texture}-casting-${u.facing}`,repeat:0,frameRate:26,startFrame:phase?phase.pose-1:0})
        return
    }
    if(dodge)pose.setTint(0x6cdfff).setAlpha(.75)
    else if(percent)pose.setFrame(`attacking1_${u.facing}_2`)
    const progress=phase?.fade??0
    if(progress)pose.setAlpha(pose.alpha*(1-progress)).setX(x+(dodge?15:0)*scale*progress)
    const tween=scene.tweens.add({targets:pose,alpha:0,duration:165*(1-progress),x:x+(dodge?15:0)*scale,onComplete:remove})
    entry.fade=tween
    pose.once('destroy',()=>tween.remove())
}
