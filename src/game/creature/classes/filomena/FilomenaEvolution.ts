import type {Creature} from "../../Creature"
import {evolution} from "./FilomenaRules"

export class FilomenaEvolution {
    points=0
    form=evolution(0)
    constructor(private readonly unit:Creature){}

    set(points:number){
        const u=this.unit,old=u.maxHealth
        this.points=points
        this.form=evolution(points)
        this.apply()
        if(u.health>0 && old>0 && old!==u.maxHealth){
            u.health=points?u.health+(u.maxHealth-old):u.health*u.maxHealth/old
            u.hud?.redrawHealth()
        }
    }
    apply(){
        FilomenaEvolution.applyTo(this.unit,this.form)
    }
    static applyTo(unit:Creature,{bonus,extra}:ReturnType<typeof evolution>){
        unit.attributes.setEvolution(bonus/100,(bonus+extra)/100)
    }
}
