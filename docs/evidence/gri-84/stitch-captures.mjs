// Publish individual grids and the four strips of the pilots grid containing Sorita and her neighbours.
// Crop before compositing: the collective 2x canvas alone is over half a GiB uncompressed.
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import sharp from 'sharp'

const [source, out] = process.argv.slice(2)
const file = join(source, 'sorita-check.json')
const evidence = JSON.parse(readFileSync(file, 'utf8'))
for (const [name, view] of Object.entries(evidence.preview)) {
    for (const shot of view.shots) {
        if (!shot.covered || shot.soritaCells.length !== 20) throw Error(shot.name)
        const individual = name === 'sorita'
        const margin = shot.soritaCells[0].width === 64 ? 270 : 500
        const width = individual ? shot.canvas.width : 2 * margin + shot.soritaCells[0].width
        const columns = individual ? [0] : [...new Set(shot.soritaCells.map(cell => cell.x - margin))].sort((a,b) => a-b)
        const tiles = []
        for (const [index, start] of columns.entries()) {
            for (const part of shot.parts) {
                const left = Math.max(start, part.x)
                const right = Math.min(start + width, part.x + part.width)
                if (right <= left) continue
                const input = await sharp(join(source, part.file)).extract({ left: left - part.x, top: 0, width: right-left, height: part.height }).png().toBuffer()
                tiles.push({ input, left: index * width + left - start, top: part.y })
            }
        }
        const result = await sharp({ create: { width: width * columns.length, height: shot.canvas.height, channels: 4, background: 'black' } }).composite(tiles).webp({lossless:true}).toBuffer()
        for (const cell of shot.soritaCells) {
            const left = individual ? cell.x : columns.indexOf(cell.x-margin) * width + margin
            const { data } = await sharp(result).extract({ left, top: cell.y, width: cell.width, height: cell.height }).removeAlpha().raw().toBuffer({resolveWithObject:true})
            const counts = new Map()
            for (let i=0; i<data.length; i+=3) {
                const rgb = data.readUIntBE(i,3)
                counts.set(rgb,(counts.get(rgb) ?? 0)+1)
            }
            if (Math.max(...counts.values()) > 0.92 * cell.width * cell.height) throw Error(shot.name+' '+cell.key+' looks empty')
        }
        shot.output = { file: shot.name+'.webp', columns, widthPerColumn: width, cellsDrawn: 20 }
        writeFileSync(join(out, shot.output.file), result)
    }
}
writeFileSync(file, JSON.stringify(evidence,null,2)+'\n')
