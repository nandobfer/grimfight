import type {RigDef,RigView,PartDef,SkinDef,ClipDef,Pose,BonePose} from '../../../scripts/creature-rig/types.ts'
const joints={root:{x:32,y:56},left:{x:27,y:43},right:{x:37,y:43},coat:{x:32,y:31},head:{x:32,y:24},
    crown:{x:32,y:8},arm:{x:41,y:29},off:{x:23,y:29},eclipse:{x:32,y:38},aurora:{x:32,y:38},hand:{x:32,y:38}}
const rig:RigDef={name:'duelist',frameSize:64,rootBone:'root',joints:{front:joints,back:joints,side:joints},
    bones:Object.keys(joints).map(name=>({name,parent:name==='root'?undefined:'root'}))}
const views:RigView[]=['front','side','back']
function sleeve(x:number,y:number,shoulder:number,bob:number):BonePose{
    const dx=x-shoulder,dy=y-29-bob
    return {y:bob,rot:-Math.atan2(dx,dy)*180/Math.PI,sy:Math.hypot(dx,dy)/11}
}
export function monarch(name:string){
    const ascended=name==='serginho_assimilated',parts:PartDef[]=[],poses:Record<string,Pose>={},clips:ClipDef[]=[]
    const drawOrder={front:[] as string[],back:[] as string[],side:[] as string[]}
    for(const view of views){
        const add=(bone:keyof typeof joints)=>{const id=`${view}-${bone}`;parts.push({id,bone,view,layer:bone==='root'?'shadow':'body'});drawOrder[view].push(id)}
        add('root');add('left');add('right')

        add('coat');add('head');add('off');add('arm');add('hand');add('eclipse')
        add('aurora');if(ascended)add('crown')
    }
    function clip(action:ClipDef['action'],count:number,frameRate:number){
        const attack=action.startsWith('attack'),cast=action==='casting',reverse=action==='attacking2'
        clips.push({action,frameRate,frames:Array.from({length:count},(_,i)=>{
            const pose=action+i,step=action==='walking'?Math.sin(i*Math.PI*2/count):0
            const bob=attack?[0,-1,-2,-1,2,1,2,0][i]:step?Math.abs(step)*1.6:Math.sin(i*Math.PI/2)*.65
            const maps:Partial<Record<RigView,Record<string,BonePose>>>={}
            for(const view of views){
                const side=view==='side',s=side?-1:1
                const arc=reverse?[35,73,110,137,93,50,14,22]:[30,5,-25,15,90,121,80,42]
                const r=attack?arc[i]:28+step*6
                const x=side?22:43,y=39+bob-(attack?Math.max(0,r-108)*.4:0)

                const hx=cast?[21,18,17,14,12,17,21][i]:(side?32:21)+step*2
                const hy=(cast?[40,31,22,18,24,34,40][i]:40)+bob
                const size=ascended?1.1:1
                const rx=side?[-36,-20,15,20,0,-40,-96,-63][i]:[-30,-42,-48,-26,0,38,90,54][i]
                const a=cast?[-30,-50,-65,-80,-60,-45,-30][i]:attack?(side?rx:-rx):-30
                maps[view]={left:{x:step*(side?6:2),y:-Math.max(0,step)*4,rot:step*10},right:{x:-step*(side?6:2),y:Math.min(0,step)*4,rot:-step*10},
                    coat:{sx:ascended?1.06:1,y:bob-3,rot:step*2},head:{y:bob,rot:attack?s*3:0},arm:sleeve(x,y,41,bob),off:sleeve(hx,hy,23,bob),
                    eclipse:{x:x-32,y:y-38,sx:size,sy:size,rot:s*r},hand:{x:hx-32,y:hy-38},
                    crown:{y:3+bob*.6},aurora:{x:hx-32,y:hy-38,sx:size,sy:size,rot:a}}
            }
            poses[pose]={views:maps};return {pose,impact:attack&&i===4}
        })})
    }
    clip('idle',4,6);clip('walking',9,10);clip('attacking1',8,12);clip('attacking2',8,12);clip('casting',7,20)
    const skin:SkinDef={name,parts,drawOrder,sources:['parts.svg'],clips,portrait:{crop:{x:11,y:1,size:42}},outline:{color:'#100e20',alphaThreshold:64},palette:{blue:'#4beeff',violet:'#b783ff'}}
    return {rig,skin,poses}
}
