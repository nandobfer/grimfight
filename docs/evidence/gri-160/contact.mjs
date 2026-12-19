import sharp from 'sharp'
import { itemRigs } from '../../../assets-src/items/index.ts'
import { normalize } from '../../../scripts/item-rig/normalize.ts'
import { render } from '../../../scripts/item-rig/render.ts'

const keys = ['sword','deathblade','bloodthirster','infinityedge','guinsoo','lichbane','flickerblade','witsend','trinityforce']
const tiles = []
for (const [i, key] of keys.entries()) {
    const rig = itemRigs[key]
    const input = `public/assets/items/${key}.png`
    const left = i * 110 + 55
    const parts = rig.parts.map(part => ({...part, svg: part.svg
        .replace(/<circle [^>]*filter="url\(#blur\)"[^>]*\/>/g, '')
        .replace(/<g transform="[^"]+"><circle r="1" fill="url\(#star\)".*?<\/g>/g, '')
        .replace(/<g fill="none" stroke="#008aff">.*?<\/g>/gs, '')}))
    tiles.push(
        {input: await normalize(`assets-src/items/legacy/${key}.png`), left:left-34, top:12},
        {input, left:left+2, top:12},
        {input, left:left-16, top:60},
        {input: await sharp(input).resize(16).png().toBuffer(), left:left-8, top:106},
        {input: await render({...rig,parts}), left:left-16, top:136},
        {input: await sharp(input).resize(96,96,{kernel:'nearest'}).png().toBuffer(), left:left-48, top:184},
    )
}
await sharp({create:{width:990,height:292,channels:3,background:'#171524'}}).composite(tiles).png().toFile('docs/evidence/gri-160/contact.png')
