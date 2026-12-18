# GRI-100 — Titanic Hydra

Validação no build de produção, Chromium (Playwright 1.65.1), Canvas por emulação de toque e WebGL via SwiftShader. O script confere o renderizador realmente iniciado. As imagens são recortes em escala original do canvas no impacto.

| Renderizador | Corpo a corpo | Diagonal | Flecha |
|---|---|---|---|
| Canvas | [0°](canvas-0.png) | [45°](canvas-45.png) | [Laherce](canvas-arrow.png) |
| WebGL | [0°](webgl-0.png) | [45°](webgl-45.png) | [Laherce](webgl-arrow.png) |

## Cenário e medição

O [script](titanic-hydra-check.mjs) abre uma masmorra, carrega Arthas e Laherce com o item, desequipa, reequipa e recalcula atributos. Fixa posições, vida máxima do portador em 1000, armadura e variação de dano para isolar a passiva. Chama `landAttack` com IA travada: o ataque de Arthas acerta diretamente; a flecha da Laherce viaja e acerta pelo overlap Arcade. Apenas o corpo da vítima fica habilitado entre os candidatos para não interceptar a flecha. O teste de área usa os centros de todos, inclusive os alvos de sondagem ocultos nas fotos.

Em cada uma das dezoito ativações, a vítima e cinco secundários receberam um bônus físico cada. Os índices em [results.json](results.json) são: vítima (0), eixo (1), laterais inclusivas (2–3), fora das laterais (4–5), arco (6), além do arco (7), atrás da origem (8), lateral dentro do antigo círculo (9), próximo ao vértice (10), aliado dentro (11). Os índices 4, 5, 7, 8, 9 e 11 não perderam vida. Cada aplicação registra vida anterior e posterior, texto, fonte, instante de combate e contador de passos de física. As duas camadas do número devem estar visíveis, com o conteúdo e posição do acerto. Também passaram três impactos imediatamente consecutivos com gráficos sobrepostos e descartados, e o encerramento por `idle` no ataque à distância.

O alvo da flecha foi deslocado de x=384 para x=383 após o lançamento. A origem acompanhou o impacto (367,384). No callback do dano, Canvas marcou 2856,83 ms (169 passos completos, flecha em 337,33;384) e WebGL 1133,33 ms (65 passos completos, flecha em 345,67;384). Em ambos, a flecha estava ativa, visível, sobreposta ao alvo, alfa 1, escala 0,05 nos dois eixos e corpo Arcade em (354;376) com 0,2 × 0,2. A leitura precede a destruição da flecha. Os relógios são independentes entre execuções.

**Dano isolado (F2).** Nos dois renderizadores a flecha reduziu a vida de 76 para 42,25. A única aplicação identificada como `Titanic Hydra` reduziu de 42,25 para 12,25. O script exige a diferença de 30 na própria aplicação. No Vitest, suprimir em memória apenas o débito de vida da Hydra no alvo primário manteve a chamada e o texto, mas reprovou a medição (0 em vez de 8,1). Sem a mutação, os 20 testes da Hydra passaram.

**Abate final (F1).** Com um único adversário ativo em (384,500), o básico de Arthas reduziu 55 para 1 em `fighting`. A Hydra reduziu 1 para −29 e o jogo entrou em `idle` na mesma chamada. O teste exige o gráfico visível na lista da câmera e mede as duas metades douradas do arco no primeiro quadro composto, longe das recompensas. A preparação do novo andar já reposicionou a equipe, mas o setor ficou no impacto. Depois, o script aguardou a destruição e confirmou a ausência do gráfico.

| Captura | Impacto (ms / passos completos) | Pixels superiores / inferiores | Descarte (ms do relógio de combate) |
|---|---:|---:|---:|
| [Canvas](canvas-finish.png) | 3118,51 / 186 | 133 / 136 | 3395,16 |
| [WebGL](webgl-finish.png) | 1150,00 / 67 | 118 / 112 | 1183,33 |

## Área de dano × desenho

O script pausa a cena no impacto e lê o PNG do `postrender` com `toDataURL`. Depois isola o mesmo Graphics sobre preto, sem redimensioná-lo. Cada setor teve um preenchimento, três `lineTo`, três arcos, três `strokePath` e três triângulos. O teste compara cada centro de pixel com o setor de referência independente do código do jogo. Limiar do vermelho: 30; tolerância de 2 px para o traço e antialiasing. Confere separadamente as duas laterais e as duas metades do destaque dourado. Nenhum pixel ausente ou excedente fora da tolerância. O excesso na contagem bruta inclui o contorno lateral.

| Direção | Pixels internos de referência | Canvas pintados / diferença radial | WebGL pintados / diferença radial |
|---|---:|---:|---:|
| 0° e flecha | 5084 | 5243 / +0,36 px | 5240 / +0,36 px |
| 45° | 4978 | 5349 / +0,45 px | 5338 / +0,38 px |
| 90° | 5084 | 5360 / +0,36 px | 5240 / +0,36 px |
| 135° | 4978 | 5350 / +0,45 px | 5342 / +0,38 px |
| 180° | 5084 | 5244 / +0,36 px | 5241 / +0,36 px |
| 225° | 4978 | 5352 / +0,45 px | 5342 / +0,38 px |
| 270° | 5084 | 5347 / +0,44 px | 5241 / +0,36 px |
| 315° | 4978 | 5348 / +0,45 px | 5338 / +0,38 px |

## Controles negativos

Mutações temporárias isoladas na transformação do Vitest, sem gravar as alterações no jogo: reduzir o raio de acerto pela metade (8 falhas), retirar a adição à cena (5), zerar alfa do preenchimento (5) ou das laterais (5), suprimir destruição (4), duplicar a vítima (3) e registrar o listener fora do escopo (2). Retiradas as mutações, `pnpm test TitanicHydra` passou nos 19 casos.

## Reprodução

1. Na raiz, executar `pnpm build-nolog` e depois `pnpm exec vite preview --port 7198 --strictPort`.
2. Em diretório temporário separado do repositório, copiar `titanic-hydra-check.mjs`, instalar `pnpm add playwright@1.65.1 pngjs@7` e disponibilizar Chromium com `pnpm exec playwright install chromium` ou a imagem Playwright correspondente.
3. Executar `pnpm exec node titanic-hydra-check.mjs` nesse diretório. `GF_URL` permite apontar para outra prévia. O script gera os recortes e `results.json`; instantes, monstros e efeitos de fundo podem variar.
