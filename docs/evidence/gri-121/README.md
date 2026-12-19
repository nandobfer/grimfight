# GRI-121 · Jacrost no tabuleiro

Comparação a 1× no Chromium, Canvas sem luz dinâmica. À esquerda, `2f1deb82`; à direita, FX Rig. O recorte mantém um pixel por pixel do canvas. Gravamos um quadro a cada dois passos de simulação.

- [Voo diagonal e contato](flight.webp): reprodução lenta, círculo Arcade em verde. O centro físico permanece 2 px à esquerda e acima da origem visual; o pó fica fora da colisão.
- [Duas tempestades](storm.webp): reprodução a 30 fps, com os dois times misturados e o `FireHit` da Megumin sobre a passagem central.
- [Aplicações em câmera lenta](impact.webp): a membrana violeta se fecha nos aliados e o gelo cresce nos inimigos. A frente de neve não determina quem recebe cada efeito.
- [Segunda arena, só o rig](alternate.webp): voo sem contorno de diagnóstico e travessia após pausar e retomar a cena. Os passos em pausa são verificados pelo script e omitidos do vídeo.
- Folhas de contato: bola [1×](snowball-1.png) e [4×](snowball-4.png); rajada [1×](protective-frost-1.png) e [4×](protective-frost-4.png).

## Resultado do cenário controlado

O script fixa as posições, desativa decisões autônomas e avança o jogo a 60 passos por segundo. Usa `Jacrost.landAttack`, `Projectile.fireAtAngle` e o contato real de `Projectile.onHit` com a invocação. Preserva `Creature.onAttackLand`, `CreatureCombat.landAttack`/`takeDamage` e `Game.onHitFx`. A parede (`onHitWall`) e a interceptação de Edno são exercitadas em `ProjectileFlight.test.ts`.

| Medida | Antes e depois, Canvas e WebGL |
| --- | --- |
| Trajetória | 42 amostras iguais, raio 6, um contato frio no passo 42 com a unidade 6 |
| Dano efetivo | 4,507444986607879 |
| `applyProtectiveFrost` | Três escudos no passo 100 e três no 111, com os mesmos valores individuais e críticos |
| `Freeze.start` e expiração | Quatro inimigos congelados a partir do passo 100; todos livres no 190 |
| Terceira conjuração interrompida | Nenhum novo escudo ou congelamento |
| Recursos dos dois novos FX | Pico de 12 sprites nas duas tempestades; zero após reset |

`compare.mjs` exige igualdade da trajetória, dos eventos, das transições de congelamento e do estado final de `Phaser.Math.RND`. O script fornece a mesma sequência a `calculateDamage` e registra os resultados antes de `gainShield` ou do dano. Os JSONs contêm as [medições originais em Canvas](before-canvas.json) e [WebGL](before-webgl.json), as [novas em Canvas](after-canvas.json) e [WebGL](after-webgl.json) e a [arena alternativa](alternate-canvas.json). WebGL usa SwiftShader; as medições não estimam FPS de uma GPU física.

O [inventário](../gri-107/inventory.json) registra 479.232 bytes RGBA para `snowball` e 1.534.272 para `protective-frost`: **2.013.504 bytes adicionais**. O exportador preservou os atlas anteriores. A prova por mutação mudou o raio, retirou as guardas contra aplicação dupla e atualização após cancelamento e suprimiu a destruição das faixas. Os 19 casos das três suítes afetadas falharam; voltaram a passar após restauração.

## Cadência na troca de velocidade (F1)

Em uma execução separada, um Jacrost dispara e o outro conjura imediatamente. Com a bola e as seis faixas ainda ativas, `Game.setManualGameSpeed` alterna entre 12 passos a 1×, 10 a 2× e 8 a 1×. A captura registra o quadro inicial de cada sprite e o quadro exibido após cada passo, junto com `combatClock.frameDeltaMs`, em [Canvas](cadence-canvas.json) e [WebGL](cadence-webgl.json).

`compare.mjs` verifica os deltas e calcula cada quadro pelo tempo de combate acumulado, FPS e sequência do atlas versionado, respeitando a fase inicial de cada faixa e a volta do loop. A tolerância de 0,0000001 ms cobre apenas arredondamento. Simular separadamente a bola ou uma faixa presa a 1× fez a comparação falhar no primeiro passo a 2×. Para verificar os JSONs sem recriar os WebPs, rode `pnpm exec node docs/evidence/gri-121/compare.mjs`.

## Reproduzir

Para jogar, execute `pnpm dev-nolog`, entre em **Nova Masmorra**, abra **Debug menu** (`<>`), escolha `jacrost` em **character** e use **spawn** com espaço livre no tabuleiro. Posicione-o na diagonal de um inimigo. Inicie com Espaço. Use uma luta longa para observar a conjuração; repita com outro Jacrost e troque de arena entre lutas.

Para repetir a captura, mantenha os scripts deste diretório na revisão nova. Sirva primeiro a revisão original em outro worktree e depois a nova, uma por vez, com `pnpm install --frozen-lockfile` e `pnpm dev-nolog --host 127.0.0.1 --port 7621 --strictPort`. Em outro terminal Linux, na raiz da revisão nova:

```bash
out="$PWD/docs/evidence/gri-121"
pw=$(mktemp -d)
pnpm --dir "$pw" add playwright@1.65.1
capture() {
    docker run --rm -i --network host --shm-size=1g -v "$pw:/pw" -v "$out:/out" -w /pw \
        mcr.microsoft.com/playwright:v1.65.1-noble node --input-type=module - "$1" "$2" < "$out/combat.mjs"
}
# Servidor na revisão original
capture before canvas
capture before webgl
# Trocar o servidor para a revisão nova
capture after canvas
capture after webgl
capture cadence canvas
capture cadence webgl
capture alternate canvas
pnpm exec node "$out/compare.mjs" "$pw"
pnpm atlas:fx --check --only snowball --sheet "$out"
pnpm atlas:fx --check --only protective-frost --sheet "$out"
```

Use uma pasta temporária fora de workspaces pnpm, com `node_modules` local acessível no volume `/pw`. A captura usa um perfil novo a cada execução. A revisão artística final depende da avaliação em movimento na prévia jogável.
