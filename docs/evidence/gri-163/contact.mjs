import sharp from 'sharp'
import { itemRigs } from '../../../assets-src/items/index.ts'
import { normalize } from '../../../scripts/item-rig/normalize.ts'
import { materials } from '../../../assets-src/items/rig/materials.ts'

const tiles = []
for (const [i,key] of ['rod','archangelstaff','voidstaff','ludenstempest','sword','deathblade','trinityforce'].entries()) {
    const input = `public/assets/items/${key}.png`
    const x = 72 + i*144
    tiles.push({input:await normalize(`assets-src/items/legacy/${key}.png`),left:x-35,top:8},
        {input,left:x+3,top:8}, {input,left:x-16,top:52},
        {input:await sharp(input).resize(16).png().toBuffer(),left:x-8,top:94},
        {input:await sharp(input).resize(128,128,{kernel:'nearest'}).png().toBuffer(),left:x-64,top:192})
    if(i>=4) continue
    const {x:dx,y,angle,scale=1}=itemRigs[key].parts[0]
    const svg=itemRigs[key].parts.slice(0,2).map(p=>p.svg).join('')
    const raw=Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="256" height="256"><defs>${materials}</defs><g transform="translate(${dx} ${y}) rotate(${angle}) scale(${scale})">${svg}</g></svg>`)
    for(const size of [32,16]) tiles.push({input:await sharp(raw).resize(size).png().toBuffer(),left:x-size/2,top:size===32?122:164})
}
await sharp({create:{width:1008,height:330,channels:3,background:'#191725'}}).composite(tiles).png().toFile('docs/evidence/gri-163/contact.png')
