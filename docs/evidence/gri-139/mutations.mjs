// Vite transforms only: each run sees a single regression, without touching the working tree.
import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const tests = ['EdnoSpectralGeometry', 'EdnoSpectralShieldArcade', 'EdnoSpectralShieldLifecycle']
const mutations = [
    ['order', 'Shield', 'a === this.hitbox ? b : b === this.hitbox ? a : undefined', 'b'],
    ['allies', 'Shield', 'if (this.isAlly(projectile.owner)) return', ''],
    ['delay', 'Shield', 'projectile.destroy(true)', 'this.scene.onRoundDispose(() => projectile.destroy(true))'],
    ['animation', 'ShieldFx', 'part.play({ key', 'part.once("animationstop", () => EventBus.emit("gamestate", "idle")); part.play({ key'],
    ['zone', 'Shield', 'const axialExtent =', 'const axialExtent = 48 +'],
    ['front', 'Geometry', 'index = i', 'index = centers.length - 1'],
    ['consume', 'Shield', 'projectile.destroy(true)', 'projectile.destroy(true);this.cleanup()'],
    ['death', 'Shield', 'this.scene.events.on("update", this.update)', 'owner.once("died", this.onGameState);this.scene.events.on("update",this.update)'],
    ['rng', 'ShieldFx', 'part.play({ key', 'Phaser.Math.RND.frac();part.play({ key'],
]
const temp = mkdtempSync(join(tmpdir(),'edno-'))
try {
    for(const [label,file,from,to] of [...mutations,['original']]) {
        const config=join(temp,`${label}.mjs`)
        writeFileSync(config, `export default {plugins:[{name:'mutation',enforce:'pre',transform(code,id){
            if(!id.endsWith('/fx/EdnoSpectral${file}.ts'))return
            const source = ${JSON.stringify(label==='rng'?'import Phaser from "phaser";':'')} + code
            return source.replace(${JSON.stringify(from)},${JSON.stringify(to)})
        }}]}`)
        const result=spawnSync('pnpm',['exec','vitest','run','--config',config,'--maxWorkers=2','--bail=1',...tests],{encoding:'utf8'})
        const log=(result.stdout+result.stderr).replace(/\x1b\[[0-9;]*m/g,'')
        if(label==='original'?result.status!==0:result.status!==1||!log.includes('AssertionError'))throw Error(label+log)
        console.log(label, log.split('\n').find(line=>line.includes(' FAIL ')||line.includes('Test Files')))
    }
} finally { rmSync(temp,{recursive:true,force:true}) }
