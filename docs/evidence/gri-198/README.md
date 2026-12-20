# GRI-198 — impactos no Chromium

Prévia Vite local, Canvas, 1152 × 768. Segui a preparação de `gri-152/combat-check.mjs`: times pelos registries, equipamento via `requestEquip`, início via `requestStartRound`, relógio em passos de 1/60 s, IA parada, animação e colisão Arcade reais. Os passos abaixo identificam a execução medida, sem fixar a duração dos ataques. A vítima estava em (400, 360), com armadura zero. Desativei a variação de dano e o crítico dos atacantes.

## Lich Bane

Antes da correção, Antonio armava a carga e seu ataque não registrava o bônus. Maximus já registrava dano. No Vitest, o ataque de Antonio reduziu a vida em 22 antes da mudança e em 162 depois, com os mesmos atributos. Um ataque sem alvo também perdia a carga antes da correção.

Com ambos os artefatos equipados e 70 de AP, cada impacto registrou `Lich Bane` (140 mágico), ataque e Hydra, nessa ordem. O número 140 apareceu com ambas as camadas visíveis e alfa do contêiner 1.

| Personagem | Passo do impacto | Posição do número | Vértice do cone | Ângulo |
| --- | ---: | --- | --- | ---: |
| Maximus | 100 | 401, 342 | 384, 360 | 0° |
| Laherce | 259 | 402, 342 | 388,69, 348,69 | 45° |
| Antonio | 399 | 401, 342 | 400, 344 | 90° |

Volley registrou 84,375 separadamente. Na colisão da flecha básica, dentro do callback de dano e antes do `postUpdate`, o sprite estava ativo e visível em (364,64; 324,64), alfa 1, escala 0,5, centro físico (370,54; 322,54). O detalhe do Recount exibiu `Lich Bane` durante a luta e após a vitória. Em uma execução de controle, a interceptação local do módulo no navegador suprimiu apenas o registro dessa fonte no medidor: a vida caiu, mas a verificação do detalhe falhou.

Em outra execução, Reno disparou contra dois inimigos alinhados e uma nova carga foi armada no primeiro `afterAttack`. No passo 495 o primeiro inimigo perdeu 260 (140 do item e 120 do ataque); o segundo perdeu apenas 120. A nova carga permaneceu armada. A flecha gravitacional de Robilton, após conjuração, tirou 158 (140 do item e 18 do ataque) no passo 785 e não atingiu o segundo inimigo.

## Titanic Hydra

Para cada ângulo, dois inimigos no eixo, a 112 e 115 px do vértice, perderam respectivamente 300 e 0 de vida. No primeiro `postrender` do efeito, recompus o recorte do quadro no Canvas com origem, escala e rotação do sprite. Com alfa mínimo 24/255, o pixel mais distante ficou a 113,59 px na horizontal e na vertical e 114,05 px na diagonal. A diferença para o raio lógico ficou abaixo de 1 px. A distância até o pixel visível mais próximo do vértice, do centro do arco e do ponto médio de cada lateral foi inferior a 0,71 px nas três direções.

No passo 489, o bônus da Hydra encerrou a luta. A cena passou para `idle` com `titanic-hydra-0` ativo e visível. O efeito foi descartado depois da exibição.
