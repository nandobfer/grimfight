import type {FxRigDefinition} from "../../../scripts/fx-rig/compose.ts"

function silk(id:string):FxRigDefinition {
    const dart=id==="dart", flight=dart||id==="spit", loop=flight||id==="root"||id==="mark"
    return {id:`filomena-${id}`,width:flight?48:96,height:flight?48:96,resolution:1,seed:275,
        orientation:flight?"right":"radial",anchor:{x:.5,y:.5},palette:{silk:"#ffe8ff"},defs:()=>"",
        clip:{count:10,fps:24,loop,phases:[["flash",0]]},layers:[{id:"silk",draw:(t,random)=>{
            const phase=2*Math.PI*t
            const glow=.75+.24*Math.cos(phase)
            if(dart)return `<path d="M-14 -5L14 0 -14 5 -8 0Z" fill="#dfa0ff" stroke="#fff"/><path d="M-11 0H9" stroke="white" stroke-width="${2.8+.4*random()}" opacity="${glow}"/>`
            if(flight)return `<circle r="17" fill="#408b37" stroke="#e8ff94" stroke-width="2"/><circle r="${10+4*glow}" fill="#aaff44"/><circle cx="${5+2*Math.sin(phase)}" cy="${-5-2*random()+Math.cos(phase)}" r="4" fill="white"/>`
            if(id==="mark")return `<path d="M-7 0L0 -9 7 0 0 9Z" fill="#a744e6" stroke="#fff" opacity="${glow}"/><circle r="${2.8+.4*random()}" fill="#caff6c"/>`
            const spread=Math.sin(t*Math.PI/2)
            let scale=id==="molt"?.18+.8*spread:.62+.36*spread
            if(loop)scale=.44
            // The strands pull taut before retracting to the center.
            if(id==="close")scale=.82+.17*Math.sin(Math.PI*Math.min(1,5*t)/2)-.9*Math.max(0,t-.2)
            const strands=Array.from({length:12},(_,i)=>`<g transform="rotate(${30*i})">
                <path d="M0 0V-44M0 -39Q6 -29 19.5 -33.8M0 -23Q5 -14 11.5 -19.9" fill="none" stroke="${i%2?"#ebaaff":"#fff"}"/>
                <circle cy="${-22-random()*20}" r="${random()*2+1}" fill="#beff64"/></g>`).join("")
            const cocoon=id==="molt"?Array.from({length:9},(_,i)=>`<ellipse rx="16" ry="30" transform="rotate(${i*21*t})" stroke="white" opacity="${1-t}" fill="#af65df" fill-opacity=".2"/>`).join(""):""
            return `<g opacity="${loop?glow:1-t*t}">${cocoon}<g transform="scale(${scale} ${scale*(id==="root"?.4:1)}) rotate(${t*30})">${strands}</g></g>`
        }}]}
}
export const silkEffects=["dart","spit","impact","root","mark","molt","spread","cathedral","close"].map(silk)
