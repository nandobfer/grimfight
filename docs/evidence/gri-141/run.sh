#!/bin/sh
set -eu
dir=docs/evidence/gri-141
image=mcr.microsoft.com/playwright:v1.65.1-noble
run() {
    docker run -i --rm --network host -v "$PW:/pw" -w /pw "$image" node --input-type=module - "$@" < "$dir/combat.mjs"
}
case $1 in
    before|after)
        run "$1" canvas capture
        run "$1" temple capture
        run "$1" webgl capture
        ;;
    performance)
        for scenario in single multi; do
            run before canvas "$scenario"
            run after canvas "$scenario"
        done
        ;;
    interrupt)
        cp "$dir/check.mjs" "$dir/interrupt.mjs" "$PW/"
        docker run --rm --network host -v "$PW:/pw" -w /pw "$image" node check.mjs
        cp "$PW/interrupt.json" "$dir/"
        ;;
    *) exit 2 ;;
esac
