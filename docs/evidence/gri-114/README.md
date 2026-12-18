# GRI-114 · Veneno na arena

Esquerda: `b4d8e2d2`. Direita: FX Rig. Recortes do Canvas a 1×, sem redimensionar. Em cada metade, Lizwan está à esquerda e Frank à direita.

![Antes e depois da aplicação, dos pulsos e da drenagem](combat.webp)

| Escala | Aplicação | Contato |
| --- | --- | --- |
| 1× | [18 quadros](poison-attack-1.png) | [10 quadros](poison-hit-1.png) |
| 4× | [Filetes e ruptura](poison-attack-4.png) | [Bolha e respingos](poison-hit-4.png) |

## Como ler a captura

`combat.mjs` abre Nova Masmorra no Chromium (1152×768), posiciona os dois pares, inicia a rodada e suspende a IA. Aciona diretamente os impactos, sem simular a antecipação da arma. Avança o jogo a passos de 1/60 s e os status pelo tempo escalado, uma vez por passo. A câmera registra um quadro a cada dois passos. Antes da sequência, verifica que a catálise sem veneno é abortada.

São três blocos consecutivos de 108 passos. Em cada bloco: ataques nos passos locais 0, 20 e 40 (drenagem no terceiro), catálise em 76. As cargas atravessam as mudanças de preset. No fim, uma nova aplicação é interrompida com `resetFloor`. O recorte permite ver a gota se alongar abaixo do primeiro contato, os pulsos compactos e a bolha no segundo esqueleto no terceiro golpe. Os números continuam acima dos impactos. A revisão artística em partida livre fica para a prévia.

`events` registra `[passo global, x do alvo, y do alvo, origem, tipo, habilidade, entrada de takeDamage, dano retornado]`. As posições distinguem os dois alvos. O roteiro isola a sequência pseudoaleatória de `calculateDamage` da usada pelos efeitos ambientais: sem esse controle o próprio legado variou entre execuções. Compara o resultado da fórmula real com entradas aleatórias idênticas; não é uma prova de sincronismo de uma run livre. `compare.mjs` exige igualdade exata antes/depois, verifica a carga única de PNG e JSON e monta o WebP.

Resultado: 69 eventos idênticos em cada comparação, incluindo dano de entrada e retorno. Foram 19 ataques, 44 pulsos de Deadly Poison, 3 drenagens de Life Drain e 3 acertos de Veneno Catalisador. Zero sprites de veneno após o reset nas quatro execuções.

| Bloco | Pico de sprites de veneno (antes → depois) | Luzes de veneno WebGL (antes → depois) |
| --- | --- | --- |
| Normal 1× | 7 → 4 | 3 → 2 |
| Econômico 2× | 9 → 4 | 0 → 0 |
| Alto 1× | 13 → 6 | 3 → 2 |

No Canvas, nenhuma luz. A duração menor reduz a sobreposição sem descartar eventos. As duas páginas adicionam 345.216 e 62.920 bytes RGBA. Na revisão da captura, o total com a tocha era de 6.293.180 bytes; o [inventário](../gri-107/inventory.json) também inclui os efeitos de gelo integrados em `main`. As páginas dos pilotos não mudaram.

Medições completas: [Canvas antes](before-canvas.json) e [depois](after-canvas.json), [WebGL antes](before-webgl.json) e [depois](after-webgl.json). `samples.stepMs` é o tempo médio de CPU em `game.step`, sem a captura, os comandos manuais ou espera explícita pela GPU. Canvas passou de 12,62 / 4,96 / 12,49 ms para 10,87 / 6,87 / 3,01 ms nos três blocos. São amostras em host compartilhado. SwiftShader renderiza por software e pode enfileirar trabalho até bloquear; esses tempos não estimam FPS em GPU física.

## Reproduzir

1. Servir a revisão `b4d8e2d2` na porta 7416 e a alteração na 7415, cada uma com `pnpm dev-nolog --host 127.0.0.1 --port PORTA --strictPort`. Usar a mesma versão do Chromium para ambas.
2. Em Linux, com Docker e Playwright em diretório temporário isolado, executar na raiz da alteração:

```sh
out="$PWD/docs/evidence/gri-114"
pw=$(mktemp -d)
pnpm --dir "$pw" add playwright@1.65.1
for label in before after; do
  for mode in canvas webgl; do
    docker run --rm --network host --ipc=host -v "$pw:/pw" -v "$out:/out" -w /pw -i \
      mcr.microsoft.com/playwright:v1.65.1-noble node --input-type=module - "$label" "$mode" < "$out/combat.mjs"
  done
done
pnpm exec node "$out/compare.mjs" "$pw"
pnpm atlas:fx --check --sheet "$pw/sheets"
```

3. Para revisar em jogo, usar o debug para colocar Lizwan e Frank perto de inimigos resistentes. Observar o primeiro pulso junto da aplicação, sobrepor cargas, conjurar, esperar novos pulsos e conferir a drenagem de Frank. Repetir contra um único alvo e em grupos próximos nos três presets a 1× e 2×, com e sem WebGL. Interromper a rodada durante o escorrimento e procurar resíduos.
