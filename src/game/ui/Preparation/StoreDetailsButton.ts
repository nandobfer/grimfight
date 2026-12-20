import type { Rect } from '../../systems/Arena/ArenaPreparationLayout'

/** Local to the recruit's feet. Input stays in the courtyard's projected coordinates. */
export class StoreDetailsButton {
    private readonly root: Phaser.GameObjects.Container
    private readonly wood: Phaser.GameObjects.Graphics
    private readonly label: Phaser.GameObjects.Text
    private rect?: Rect

    constructor(parent: Phaser.GameObjects.Container) {
        this.root = new Phaser.GameObjects.Container(parent.scene).setVisible(false)
        this.wood = new Phaser.GameObjects.Graphics(parent.scene)
        this.label = new Phaser.GameObjects.Text(parent.scene, 0, 0, 'Detalhes', {
            fontFamily: 'Georgia, serif', fontStyle: 'bold', resolution: 2,
            color: '#ffe4ac', stroke: '#190e0a', strokeThickness: 2,
        }).setOrigin(0.5)
        this.root.add([this.wood, this.label])
        parent.add(this.root)
    }

    sync(rect: Rect, home: {x:number; y:number}) {
        this.root.setVisible(true).setPosition(rect.x + rect.w/2 - home.x, rect.y + rect.h/2 - home.y)
        if (rect === this.rect) return
        this.rect = rect
        const w = Math.floor(rect.w/2)-2, h = Math.min(9, Math.floor(rect.h/2)-2)
        const rim = [{x:-w+3,y:-h},{x:w-3,y:-h},{x:w,y:-h+3},{x:w,y:h-3},
            {x:w-3,y:h},{x:-w+3,y:h},{x:-w,y:h-3},{x:-w,y:-h+3}]
        this.wood.clear().lineStyle(3,0x160e0a).strokePoints(rim,true)
            .fillStyle(0x321d15).fillPoints(rim,true).fillStyle(0x543523).fillRect(-w+2,-h+1,2*w-4,h-1)
            .lineStyle(1,0xb68146).strokePoints(rim,true).lineStyle(1,0xf0c583).lineBetween(-w+4,-h,w-4,-h)
        if (w >= 28) for (const x of [4-w,w-4]) this.wood.fillStyle(0xefbb70).fillCircle(x,0,1.3)
        this.label.setFontSize(w>=32 ? 13 : 11).setScale(Math.min(1,(2*w-(w>=28?11:2))/this.label.width),1)
    }

    highlight(state: 'idle' | 'hover' | 'pressed') {
        if (!this.root.active) return
        this.label.setColor(state==='idle' ? '#ffe4ac' : '#ffffff')
        this.root.setScale(state==='pressed' ? 0.94 : 1)
    }

    hide() {
        this.highlight('idle')
        this.root.setVisible(false)
    }
}
