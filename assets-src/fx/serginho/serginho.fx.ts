import type {FxRigDefinition} from '../../../scripts/fx-rig/compose.ts'
export const serginhoEffects=['extract','rise','absorb','transform','return','dissolve','revive','mark','crown','aura'].map((name,index):FxRigDefinition=>({
 id:`serginho-${name}`,seed:273+index,width:96,height:96,resolution:1,orientation:'radial',anchor:{x:.5,y:.5},
 clip:{count:12,fps:24,loop:false,phases:[['flash',0]]},palette:{edge:'#bb77ff'},defs:()=>'',layers:[{id:'mist',draw:(t,rng)=>{
 const r=6+30*(name==='absorb'?1-t:t),color=['#ba89ff','#9144ff','#551d92','#e9adff','#b768ff','#692dac','#faeaff'][index]??'#ce83ff'
 const mist=Array.from({length:20},(_,i)=>`<path transform="rotate(${i*18+t*95}) translate(${r*rng()} 0)" d="M-6 0Q3 -8 11 2L0 -1Z" opacity=".75"/>`).join('')
 const fade=1-t*.85
 const opacity=name==='absorb'?fade*Math.min(1,.58+.42*t/.18):fade
 return `<g fill="${color}" opacity="${opacity}"><circle r="${r}" stroke="${color}" stroke-width="2" fill="none"/>${mist}<path d="M-12 -9L-5 -3 0 -15 5 -3 12 -9 8 3H-8Z" stroke="#f4dfff"/></g>`
 }}]
}))
