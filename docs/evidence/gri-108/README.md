# GRI-108 — Chromium 159 headless

Capturas de partidas locais distintas em 1280×720. [Preparação anterior](beforeidle.jpg), [luta anterior](beforefight.jpg), [clássico](classic.jpg), [ampliado](seven.jpg), [12 × 9](demo.jpg) e [luta ampliada](fight.jpg). A demonstração avançou do andar 11 para o 12 após acelerar para 4×. A redução para o clássico foi recusada; ao sair, os IDs dos personagens, as chaves da partida e o estado de Phaser.Math.RND coincidiram com os de origem.

## Interações e persistência

Em 844×390, por toque no menu de debug: aplicar [7×7 com zonas](zones.jpg), montar o confronto em 9×8, tentar reduzir para 5×5 e sair do teste. O aviso recusou a redução; a saída restaurou o clássico.

Arraste de personagem com mouse para as extremidades da última linha, alternando esquerda e direita nos três presets em 1920×1080, 1280×720, [390×844](portrait.jpg) e [844×390](landscape.jpg): os 12 destinos coincidiram com as células confirmadas. [Taverna](tavern.jpg) aberta por toque, arraste de Jadis pelo marcador de nível até a última linha: 13 aliados e nenhum fantasma ativo após soltar.

Save de seis aliados de nível inicial com posições duplicadas: quatro em campo, dois no banco com coordenadas zeradas, um arco devolvido e persistido na bolsa. Na demonstração, abrir a bolsa por toque e arrastar `rod` até Ymir removeu o componente da bolsa e equipou a unidade. Após game over temporário e atualização externa do ouro no armazenamento local, o retorno carregou o novo saldo, os quatro aliados, os dois reservas e o arco.

Após equipar Ymir, seis trocas consecutivas entre 7×7 e 9×8 mantiveram 220 objetos de exibição, 33 corpos dinâmicos, 79 inscrições no EventBus e 6 listeners de resize em cada `game-ready`.

## Multidão

`crowd.jsonl` contém os relatórios originais: um por combinação de arena, disposição e quantidade. Chromium headless em Linux/Docker, Canvas por software, 1280×720, DPR 1, qualidade normal, 1×, estratégia indexed, habilidades travadas, 550 ms de estabilização e 2500 ms por medição. Servidor compartilhado com testes concorrentes; as amostras curtas variam com a carga e não estimam FPS de GPU dedicada. Campos `unavailable` indicam ausência de amostra, não valor zero.

| Arena | Execuções | FPS médio mínimo–máximo entre execuções | Cruzamentos de parede |
|---|---:|---:|---:|
| 5×5 | 12 | 4,4–51,3 | 0 |
| 7×7 | 12 | 13,0–30,6 | 0 |
| 9×8 | 12 | 18,6–30,2 | 0 |

Para reproduzir, selecione cada arena e rode `dense`, `dispersed`, `edges` e `corridor` para 10, 25 e 50 unidades. Consulte `snapshot` para tempos, recursos e consultas; `trajectory` para limites. A matriz é um teste de execução, sem limiar de aprovação de desempenho.
