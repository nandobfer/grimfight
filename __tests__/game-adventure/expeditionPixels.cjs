const sharp = require('sharp')
const fs = require('node:fs')
const threshold = 150

// Count the orange outline in the arena, excluding the HUD and minimap.
async function outline(file) {
    const { data, info } = await sharp(file).removeAlpha().raw().toBuffer({resolveWithObject:true})
    let count = 0
    for (let y=150;y<info.height;y++) for (let x=310;x<info.width-190;x++) {
        const i = (y*info.width+x)*3
        if (data[i]>240 && Math.abs(data[i+1]-192)<14 && Math.abs(data[i+2]-118)<14) count++
    }
    if (count < threshold) throw new Error(`${file}: marcação ausente (${count} pixels)`)
    return count
}
module.exports = outline
if (require.main === module) {
    const dir = process.env.ADVENTURE_SHOTS || 'docs/evidence/gri-205'
    Promise.all(fs.readdirSync(dir).filter(f=>/^\d-.*\.png$/.test(f)).map(async f=>[f,await outline(`${dir}/${f}`)]))
        .then(rows=>console.log(Object.fromEntries(rows)))
}
