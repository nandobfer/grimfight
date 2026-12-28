import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { assetPreviewManifest } from './assetPreviewManifest.mjs'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import manifest from '../src/game/systems/Audio/TowerBlocks.json' with {type:'json'}

const folder = process.env.MUSIC_PRIVATE_S22
const take = folder && JSON.parse(readFileSync(join(folder,'tower.json'),'utf8'))
if (take && JSON.stringify(take)!==JSON.stringify(manifest)) throw Error('Different S22 revision')
const privateMusic = take && {
    name: 'private-tower-listening',
    apply: 'serve',
    config: () => ({define:{__PRIVATE_TOWER__: 'true'}}),
    configureServer(server) {
        const files = new Set(Object.values(take).flatMap(t=>t.chunks.map(b=>b.file)))
        server.middlewares.use((req,res,next)=>{
            if (!req.url.startsWith('/assets/')) return next()
            const file = req.url.split('?')[0].slice('/assets/'.length)
            if (!files.has(file) || !/^music\/[\w-]+\.mp3$/.test(file)) return next()
            if (!['127.0.0.1','::1','::ffff:127.0.0.1'].includes(req.socket.remoteAddress)
                || !/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(req.headers.host)
                || req.headers['x-forwarded-for'] || req.headers['sec-fetch-site']!=='same-origin') {
                res.statusCode=403
                return res.end()
            }
            try {
                const bytes=readFileSync(join(folder,file))
                res.setHeader('Cache-Control','no-store')
                res.setHeader('Content-Type','audio/mpeg')
                res.end(bytes)
            } catch {
                res.statusCode=404
                res.end()
            }
        })
    }
}

// https://vitejs.dev/config/
export default defineConfig({
    base: './',
    define: {
        __ASSET_VERSION__: JSON.stringify(`${Date.now().toString(36)}`),
    },
    plugins: [
        react(),
        privateMusic,
        assetPreviewManifest(),
    ],
    server: {
        proxy: process.env.ADVENTURE_PROXY ? { '/adventure/signal': { target: process.env.ADVENTURE_PROXY, changeOrigin:false } } : undefined,
        port: 8080
    }
})
