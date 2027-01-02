import {SLIME_SKIN,SLIME_POSES,SLIME_RIG} from '../slime/slime.skin.ts'
export const remuloRig=structuredClone(SLIME_RIG)
remuloRig.bones=[...remuloRig.bones,{name:'head',parent:'face'},{name:'pelvis',parent:'body'}]
for(const joints of Object.values(remuloRig.joints)){
    Object.assign(joints,{head:joints.face,pelvis:joints.body})
}
export const remuloSkin={...SLIME_SKIN,name:'remulo',portrait:{crop:{x:10,y:18,size:44}},outline:{color:'#044662',alphaThreshold:110}}
export const remuloPoses={...structuredClone(SLIME_POSES)}
for(const [i,y] of [0,0,0,-2,-6,-9,-7,-2,0].entries()){
    const bones=remuloPoses[`walking-${i}`].bones!
    Object.assign(bones,{body:{...bones.body,y},shadow:{sx:1+y/24}})
}
for(const [i,n] of [0,2,4,5,6,7,8].entries())remuloPoses[`casting-${i}`]=remuloPoses[`walking-${n}`]
