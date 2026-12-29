import type { Track } from "./MusicCatalog"

// Remember the actual start, never a speculation made while warming the next block.
export class ThematicMusicState {
    private current?: "sepulchre"|"condemned"
    private next: "sepulchre"|"condemned" = "sepulchre"

    get preferred() { return this.current ?? this.next }
    played(key:Track) {
        if(key!=="sepulchre" && key!=="condemned") return
        this.current=key
        this.next=key==="sepulchre"?"condemned":"sepulchre"
    }
    leave() { this.current=undefined }
    snapshot() { return {current:this.current,next:this.next} }
    restore(data?:{current?:unknown;next?:unknown}) {
        if(data?.next==="condemned") this.next="condemned"
        if(data?.current==="sepulchre" || data?.current==="condemned") this.played(data.current)
    }
}
