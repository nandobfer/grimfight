import type {FxRigDefinition} from '../../../scripts/fx-rig/compose.ts'
function clip(name:string,color:string):FxRigDefinition{
    const slash=name.endsWith('slash'),parry=name.endsWith('parry'),cross=name==='dual-parry'
    return {id:`kirido-${name}`,seed:272,width:96,height:96,resolution:1,orientation:slash?'right':'radial',anchor:{x:.5,y:.5},
        clip:{count:10,fps:slash?60:36,loop:false,phases:[['flash',0]]},palette:{edge:color},defs:()=>'',
        layers:[{id:'edge',draw:(t,rng)=>{
            const particles=Array.from({length:16},(_,i)=>`<path transform="rotate(${i*22.5}) translate(${7+t*(20+9*rng())})" fill="${cross&&i%2?'#bc7aff':color}" d="M-5 0L1 -1.4 5 0 1 1.4Z"/>`).join('')
            const arc='<path d="M-7 -39 Q61 0 -7 39 Q42 0 -7 -39"/><path d="M-7 -39 Q57 0 -7 39" fill="none" stroke="white" stroke-width="2"/>'
            const blade='<path d="M-20 20L16 -20 24 -24 20 -16 -20 23Z" stroke="white"/>'
            const art=slash?`<g transform="rotate(${(t-.5)*(name==='eclipse-slash'?92:-92)+(rng()-.5)*8})">${arc}</g>`:
                parry?`${blade}${cross?`<g transform="scale(-1 1)" fill="#b65dff">${blade}</g>`:''}<g transform="scale(.72)">${arc}</g>${particles}`:
                name==='dodge'?Array.from({length:7},(_,i)=>`<path transform="translate(${12*t-6} ${i*6-18})" d="M-32 0L${14+15*rng()} -3 12 0Z"/>`).join(''):
                `<circle r="${12+30*t}" fill="none" stroke="${color}" stroke-width="${6-5*t}"/><circle r="${10+29*t}" fill="none" stroke="white"/>${particles}`
            // Give the cut and sidestep a short build-up before the existing fade.
            const scale=slash||name==='dodge'?Math.min(1,.72+t):1
            return `<g transform="scale(${scale})" opacity="${Math.max(.07,1-t*t)}" fill="${color}">${art}</g>`
        }}]}
}
export const kiridoEffects=[clip('awakening','#49deff'),clip('eclipse-slash','#b44bff'),clip('aurora-slash','#38dfff'),clip('parry','#ffbb39'),clip('dual-parry','#55dfff'),clip('dodge','#68cfff')]
