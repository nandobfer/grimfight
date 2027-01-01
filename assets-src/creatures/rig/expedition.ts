import type {RigDef,SkinDef,Pose,RigView,PartDef, BonePose} from '../../../scripts/creature-rig/types.ts'
import {SKELETON_CLIPS} from '../skeleton/skeleton.skin.ts'

/** A planted root with independently articulated limbs, mantle and muzzle. */
export function expeditionRig(name:string) {
 const wolf=name==='forest_wolf'||name.startsWith('pastor_'), spider=name==='forest_spider'||name==='abyssal_crawler',beast=wolf||spider
 const limbs=spider?8:4
 const legs=Array.from({length:limbs},(_,i)=>'limb'+i)
 const order=['shadow',...legs.slice(0,2),'torso','head',...legs.slice(2),...(name==='lich'?['souls']:[])]
 const parts:PartDef[]=[]
 const joints=(view:RigView)=>{
    const side=view==='side'
    const x=wolf&&side?17:32,y=beast?35:21
    return {...(name==='silvano'?{pelvis:{x:32,y:41}}:{}),...(name==='lich'?{souls:{x:32,y:31}}:{}),root:{x:32,y:56},shadow:{x:32,y:56},torso:{x:32,y:beast?38:33},head:{x,y},
        ...Object.fromEntries(legs.map((k,i)=>[k,{x:32+(i%2?1:-1)*(spider?9:wolf?11:i<2?6:12),y:name==='pastor_raven'?28:beast?39:i<2?41:29}]))}
 }
 const rig:RigDef={name,frameSize:64,rootBone:'root',bones:[{name:'root'},...(name==='silvano'?[{name:'pelvis',parent:'root'}]:[]),...order.map(k=>({name:k,parent:k==='head'||(!beast&&legs.indexOf(k)>=2)?'torso':'root'}))],joints:{front:joints('front'),back:joints('back'),side:joints('side')}}
 function draw(view:RigView){return order.map(bone=>{
    const id=view+'-'+bone
    parts.push({id,bone,view,layer:bone==='shadow'?'shadow':bone==='souls'?'fx':'body'})
    return id
 })}
 const poses:Record<string,Pose>={}
 const clips=SKELETON_CLIPS.map(clip=>({...clip,frames:clip.frames.map((frame,i)=>{
    const pose=clip.action+i,walk=clip.action==='walking',cast=clip.action==='casting',attack=clip.action.startsWith('attacking')
    const wave=Math.sin(i*Math.PI*2/clip.frames.length),load=attack?(i===4?1:i<4?-i*.14:.28):0
    const pulse=cast?Math.sin(i*Math.PI/clip.frames.length):0
    const bones:Record<string,BonePose>={torso:{y:wave*(walk?1.6:.7)-pulse*2,rot:load*(wolf?-7:6)},head:{y:load*3-wave*.6,rot:wave*4-pulse*9}}
    legs.forEach((k,j)=>{
        const sign=j%2?1:-1, step=walk?wave*(j%4===0||j%4===3?1:-1):0
        bones[k]=!beast&&j>=2?{rot:sign*(wave*3+step*7+pulse*22+load*(j===2?28:15)),x:-sign*3,y:load*2-(name==='glacial_guardian'?3:0)}:{rot:step*(spider?9:18),y:-Math.max(0,step)*3-(spider?0:Math.abs(step)*1.8)}
    })
    if(name==='pastor_raven') {
        for(const j of [2,3]) bones[legs[j]]={rot:(j===2?-1:1)*(attack?65:wave*37),y:wave*2}
        bones.torso.y=wave*2
    }
    if(name==='silvano') bones.limb3={rot:attack?load*18:wave*3,y:cast?-pulse*6:walk?-2*Math.max(0,wave):0}
    if(name==='lich') bones.souls={rot:i*360/clip.frames.length}
    if(name==='lich'||name==='archdemon') bones.head.y=(bones.head.y??0)+3
    if(name==='seraph'||name==='devourer') for(const j of [2,3]) {
        const sign=j===2?-1:1
        bones[legs[j]]={rot:sign*(wave*7-pulse*34+load*15),y:wave*2-pulse*3}
    }
    if(name==='solar_construct'||name==='void_watcher') bones.torso.y=wave*2-pulse*3
    // Keep the articulated feet below the hem as the torso breathes.
    if(name==='solar_construct'||name==='seraph'||name==='devourer') {
        for(const foot of legs.slice(0,2)) bones[foot].y=(bones[foot].y??0)+2
    }
    if(name==='wraith') bones.torso.y=wave*2-pulse*3
    poses[pose]={bones,views:{side:{torso:{x:-load*4},head:{x:-load*2}},back:{head:{y:-load*5}}}}
    return {...frame,pose}
 })}))
 const skin:SkinDef={name,...(name==='silvano'?{portrait:{crop:{x:9,y:2,size:46}}}:{}),sources:['parts.svg'],parts,drawOrder:{front:draw('front'),side:draw('side'),back:draw('back')},outline:{color:'#0b101b',alphaThreshold:24},palette:{},clips}
 return {rig,skin,poses}
}
