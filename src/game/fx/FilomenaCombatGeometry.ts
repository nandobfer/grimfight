/** Each flight has a 48px logical frame; trimming preserves the central anchor. */
export function configureSilk(body:Phaser.Physics.Arcade.Sprite,spit:boolean){
    body.setScale(.5)
    const radius=(spit?5:2)/body.scaleX
    body.setCircle(radius,body.displayOriginX-radius,body.displayOriginY-radius)
}
