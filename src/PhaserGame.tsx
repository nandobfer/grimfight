import { forwardRef, useEffect, useLayoutEffect, useRef } from 'react';
import StartGame from './game/main';
import type { RunLaunch } from './game/systems/Run/RunConfiguration'
import { EventBus } from "./game/tools/EventBus"

export interface IRefPhaserGame
{
    game: Phaser.Game | null;
    scene: Phaser.Scene | null;
}

interface IProps
{
    launch: RunLaunch
    currentActiveScene?: (scene_instance: Phaser.Scene) => void
}

export const PhaserGame = forwardRef<IRefPhaserGame, IProps>(function PhaserGame({ currentActiveScene, launch }, ref)
{
    const game = useRef<Phaser.Game | null>(null!);

    useLayoutEffect(() =>
    {
        // StrictMode immediately cleans up the trial mount before the microtask runs.
        let cancelled = false
        queueMicrotask(() => {
            if (cancelled || game.current) return
            game.current = StartGame("game-container", launch);

            if (typeof ref === 'function')
            {
                ref({ game: game.current, scene: null });
            } else if (ref)
            {
                ref.current = { game: game.current, scene: null };
            }

        })
        return () =>
        {
            cancelled = true
            if (game.current)
            {
                game.current.destroy(true);
                if (game.current !== null)
                {
                    game.current = null;
                }
            }
        }
    }, [ref, launch]);

    useEffect(() =>
    {
        const onSceneReady = (scene_instance: Phaser.Scene) => {
            if (currentActiveScene && typeof currentActiveScene === "function") {
                currentActiveScene(scene_instance)
            }

            if (typeof ref === "function") {
                ref({ game: game.current, scene: scene_instance })
            } else if (ref) {
                ref.current = { game: game.current, scene: scene_instance }
            }
        }
        EventBus.on("current-scene-ready", onSceneReady)
        return () => {
            EventBus.off("current-scene-ready", onSceneReady)
        }
    }, [currentActiveScene, ref]);

    return (
        <div id="game-container"></div>
    );

});
