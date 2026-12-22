import { expeditionRig } from './expedition.ts'
import type { BonePose, Pose, RigView, PartDef } from '../../../scripts/creature-rig/types.ts'

export function dragonRig(name:string) {
    const {rig,skin,poses}=expeditionRig(name)
    const parts:PartDef[]=[]
    const bones=['tail','wingL','wingR','jaw']
    const phases=['emberA','emberB','emberC']
    const order=(view:RigView)=>{
        const keys=['shadow','tail','wingL','wingR','limb0','limb1','torso','limb2','limb3','head','jaw',...phases]
        if(view==='back') keys.splice(1,keys.length-1,'head','jaw',...phases,'limb2','limb3','torso','wingL','wingR','limb0','limb1','tail')
        if(view==='side') keys.splice(1,keys.length-1,'tail','wingL','limb0','limb2','torso','limb1','limb3','wingR','head','jaw',...phases)
        return keys.map(key=>{
            const id=view+'-'+key
            parts.push(phases.includes(key)?{id,bone:'jaw',layer:'fx',effect:key,view}:
                {id,bone:key,layer:key==='shadow'?'shadow':'body',view})
            return id
        })
    }
    const joints=(view:RigView)=>({...rig.joints[view],head:{x:view==='side'?17:32,y:28},jaw:{x:view==='side'?17:32,y:34},
        wingL:{x:26,y:32},wingR:{x:38,y:32},tail:{x:39,y:41}})
    const animated:Record<string,Pose>={}
    const clips=skin.clips.map(c=>({...c,frames:c.frames.map((f,i)=>{
        const t=i/c.frames.length, wave=Math.sin(2*Math.PI*t),cast=c.action==='casting'?Math.sin(Math.PI*t):0
        const sweep=c.action==='attacking2'?wave:0, bite=c.action==='attacking1'?Math.sin(t*Math.PI):0
        const pose=poses[f.pose], phase=phases[i%3]
        const movement:Record<string,BonePose>={...pose.bones,tail:{rot:wave*8+sweep*36,y:-Math.max(0,sweep)*6},
            wingL:{rot:wave*6+cast*21},wingR:{rot:-wave*6-cast*21},jaw:{y:cast*4+bite*3},
            head:{y:-cast*4+3*bite,x:sweep*3,rot:sweep*13}}
        for(let j=0;j<4;j++) movement['limb'+j]={y:2-(c.action==='walking'? Math.max(0,wave*(j===0||j===3?1:-1))*4:0)}
        const key=f.pose+'@'+phase
        animated[key]={...pose,bones:movement,effects:{[phase]:cast}}
        return {...f,pose:key}
    })}))
    const planted=rig.bones.map(b=>b.name.startsWith('limb')?{...b,parent:'root'}:b)
    return {rig:{...rig,bones:[...planted,...bones.map(name=>({name,parent:name==='jaw'?'head':'torso'}))],
        joints:{front:joints('front'),side:joints('side'),back:joints('back')}},
        skin:{...skin,parts,drawOrder:{front:order('front'),back:order('back'),side:order('side')},clips},poses:animated}
}
