# GRI-191 — congelamentos sobrepostos

Combate local no Chromium, arena Masmorra, Ymir contra Skeleton. Com a rodada em `fighting`, foram aplicados dois `Freeze` ao esqueleto nos quadros 15 e 44. O avanço do Phaser foi controlado em passos de 1/60 s. Cada recorte acompanha o centro da unidade pela câmera. As coordenadas independentes do recorte estão em [gri191.json](gri191.json), com o horário da execução, velocidade, quadro, mana e contadores de `afterAttack` e `cast`.

| Caminhada (14) | Primeiro gelo (27) | Sobreposição (54) | Só o segundo (80) | Retomada (110) |
| --- | --- | --- | --- | --- |
| ![](gri191-0.png) | ![](gri191-1.png) | ![](gri191-2.png) | ![](gri191-3.png) | ![](gri191-4.png) |

Do quadro 15 ao 91, o sprite e o corpo mantiveram as coordenadas do quadro 14. A velocidade caiu de 50 para zero, a pose ficou em `walking_down_2` e a mana permaneceu em 2,5. Não houve ataque concluído ou conjuração nesse intervalo. Ymir se aproximou, e no quadro 110 o esqueleto já estava em `attacking1_down_1`, com 5,5 de mana.
