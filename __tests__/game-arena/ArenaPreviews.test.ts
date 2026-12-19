import {expect,it} from 'vitest'
import sharp from 'sharp'
import {readdirSync} from 'node:fs'
import {themes} from '../../src/game/systems/Arena/ArenaThemeRegistry'
import {arenas} from '../../src/game/systems/Arena/ArenaPresets'
import {previewPath} from '../../src/game/systems/Arena/ArenaCanvas'
import {ArenaGeometry} from '../../src/game/systems/Arena/ArenaGeometry'

it('ships one decodable WebP at the correct aspect ratio per registered combination',async()=>{
    const paths = []
    for (const theme of themes) for (const preset of arenas) {
        const file = previewPath(theme.id,preset.id)
        const image = sharp('public/assets/'+file)
        const {format,width,height} = await image.metadata()
        expect(format).toBe('webp')
        const geometry = new ArenaGeometry(preset)
        expect(Math.abs(height-width*geometry.height/geometry.width)).toBeLessThan(1)
        expect((await image.stats()).entropy).toBeGreaterThan(1)
        paths.push(file)
    }
    const root='arenas/previews/'
    expect(readdirSync('public/assets/'+root,{recursive:true}).filter(x=>x.endsWith('.webp')).map(x=>root+x).sort()).toEqual(paths.sort())
})
