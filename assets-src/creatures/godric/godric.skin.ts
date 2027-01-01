import type { RigDef, RigView, ClipDef, SkinDef, PartDef, Pose, BonePose } from "../../../scripts/creature-rig/types.ts"

const joints = {
    root:{x:32,y:56}, pelvis:{x:32,y:44}, left:{x:26,y:45}, right:{x:38,y:45}, chest:{x:32,y:40},
    head:{x:32,y:23}, sword:{x:32,y:37}, sleeveL:{x:20,y:30}, sleeveR:{x:44,y:30},
}
const rig:RigDef = {
    name:"bishop",frameSize:64,rootBone:"root",joints:{front:joints,side:joints,back:joints},
    bones:Object.keys(joints).map(name=>({name,parent:name==="root"?undefined:name==="head"?"chest":"root"})),
}
const views:RigView[] = ["front","side","back"]
const poses:Record<string,Pose> = {}
const clips:ClipDef[] = []
// Both gauntlets belong to the grip. Stretch each articulated sleeve from its
// pauldron to the corresponding contact along the rotated hilt.
function sleeve(x:number,y:number,angle:number,side:number,bob:number,shift:number):BonePose {
    const rad = angle*Math.PI/180
    const dx=x-side*3*Math.sin(rad)-32-12*side-shift
    const dy=y+side*3*Math.cos(rad)-30-bob
    return {x:shift,y:bob,rot:-Math.atan2(dx,dy)*180/Math.PI,sy:Math.hypot(dx,dy)/12}
}
// Raise the grip at the low points of each swing so the blade and its lit
// trail clear the ground. Both gauntlets follow the adjusted grip.
const gripLift = {
    attacking1: {front:[0,0,0,0,17,16,0,0], side:[0,0,0,0,0,9,3,0], back:[11,0,0,0,6,9,0,4]},
    attacking2: {front:[0,0,0,0,16,12], side:[0,0,0,0,0,9], back:[11,0,0,0,12,13]},
}
function clip(action:ClipDef["action"],frameRate:number,angles:number[],front=angles) {
    const attack=action.startsWith("attack"), prayer=action==="casting"
    const lift = action === "attacking1" || action === "attacking2" ? gripLift[action] : undefined
    clips.push({action,frameRate,frames:angles.map((angle,i)=>{
        const pose=action+i, step=action==="walking"?Math.sin(i*2*Math.PI/9):0
        const bob=attack?[0,-1,-2,-1,2,3,2,1][i]:prayer?i*.25:step?Math.abs(step)*2:Math.sin(i*Math.PI/2)*.55
        const swing=attack?[0,-1,-2,0,3,2,1,0][i]:step
        const maps:Partial<Record<RigView,Record<string,BonePose>>>={}
        for(const view of views){
            const side=view==="side", shift=side?-swing:swing
            const rot=side?angle:view==="back"&&attack?180-front[i]:front[i]
            const x=32+shift+(side?-10:prayer?Math.max(0,6-i*2):attack?Math.sin(rot*Math.PI/180)*7:6)
            const y=(attack||prayer?38:42)+bob-(prayer?Math.min(9,i*2):attack&&i<4?i*3:0)-(lift?.[view][i] ?? 0)
            maps[view]={
                left:{x:step*(side?6:1),y:-Math.max(0,step)*4,rot:step*10},
                right:{x:-step*(side?6:1),y:Math.min(0,step)*4,rot:-step*10},
                chest:{x:shift,y:bob,rot:side?-swing*2:swing},head:{y:prayer?i*.45:0,rot:prayer&&side?-i*2:0},
                sword:{x:x-32,y:y-37,rot,sy:action==="attacking2"&&side&&i===3?.58:1},
                sleeveL:sleeve(x,y,rot,-1,bob,shift),sleeveR:sleeve(x,y,rot,1,bob,shift),
            }
        }
        poses[pose]={views:maps,effects:{trail:attack&&i>=3&&i<=5?[.38,1,.56][i-3]:0,
            low:prayer&&i>=2?1:0,mid:prayer&&i>=4?1:0,high:prayer&&i>=5?1:0}}
        return {pose,impact:attack&&i===4}
    })})
}
clip("idle",6,[-26,-28,-26,-24],[30,32,30,28])
clip("walking",10,[-26,-29,-31,-28,-25,-23,-24,-26,-27],[34,36,38,37,34,32,30,31,33])
clip("attacking1",10,[-26,12,51,14,-87,-133,-123,-61],[34,58,88,122,202,231,264,307])
clip("attacking2",10,[-26,45,95,0,-92,-134],[34,67,105,132,225,276])
clip("casting",20,[-26,-17,-8,-3,0,0,0],[34,22,12,4,0,0,0])

export function bishop(name:string) {
    const holy=name==="godric_fervor", parts:PartDef[]=[]
    const drawOrder={front:[] as string[],side:[] as string[],back:[] as string[]}
    for(const view of views){
        function add(id:string,bone:keyof typeof joints,layer:PartDef["layer"]="body",effect?:string){
            if(!parts.some(p=>p.id===id))parts.push({id,bone,layer,effect,view})
            drawOrder[view].push(id)
        }
        const addView=(id:string,bone:keyof typeof joints,layer:PartDef["layer"]="body",effect?:string)=>add(`${view}-${id}`,bone,layer,effect)
        addView("shadow","root","shadow")
        addView("left","left")
        addView("right","right")
        const weapon=()=>{
            addView("l","sleeveL")
            addView("r","sleeveR")
            if(holy)addView("trail","sword","fx","trail")
            addView("blade","sword")
            for(const key of ["low","mid","high"])addView(key,"sword","fx",holy?undefined:key)
        }
        if(view==="back")weapon()
        addView("chest","chest")
        addView("face","head")
        if(view!=="back")weapon()
    }
    const skin:SkinDef={name,parts,drawOrder,sources:["parts.svg"],clips,portrait:{crop:{x:10,y:1,size:44}},
        outline:{color:"#130f1e",alphaThreshold:64},palette:{gold:"#ffce58",steel:"#63708a"}}
    return {rig,skin,poses}
}
