import type {FxRigDefinition} from '../../../scripts/fx-rig/compose.ts'

function gel(name:string):FxRigDefinition{
    const burst=name==='splash'
    return {id:`remulo-${name}`,seed:274,width:64,height:64,resolution:1,orientation:'radial',anchor:{x:.5,y:.5},
        clip:{count:12,fps:burst?40:24,loop:!burst,phases:[['flow',0]]},palette:{rim:'#58ffed'},defs:()=>'',
        layers:[{id:'gel',draw:(t,random)=>{
            const glint=-1.5-random()
            const angle=8*(random()-.5)
            const drop=`<circle r="6" fill="#0ac9ce" stroke="#acffff"/><circle cy="-2" cx="${glint}" r="2" fill="white"/>`
            if(name==='orb')return `<g transform="rotate(${360*t})">${drop}</g>`
            if(burst)return `<g opacity="${1-t}" fill="#71ffea"><g transform="scale(${1-t} ${1+t})">${drop}</g>${Array.from({length:9},(_,i)=>`<ellipse transform="rotate(${40*i+angle}) translate(${6+18*t})" rx="3" ry="1.4"/>`).join('')}</g>`
            return `<circle r="18" fill="#001e58" opacity=".82"/>${['#06a9d8','#3aefdc','#e0ffff'].map((c,i)=>`<g transform="rotate(${t*360*(i+1)+angle}) scale(${1-i*.23})" fill="${c}">${[0,120,240].map(a=>`<path transform="rotate(${a})" d="M-30 0Q-11 -31 6 -6Q-9 -20 -30 0"/>`).join('')}</g>`).join('')}`
        }}]}
}
export const remuloEffects=['orb','splash','vortex'].map(gel)
