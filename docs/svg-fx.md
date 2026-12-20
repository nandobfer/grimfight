# Referência histórica de desenho SVG

A integração atual usa [FX Rig](fx-rig.md). Estas convenções descrevem apenas o formato antigo.

### Regras para FX e Projéteis

- **Frame individual:** `64x64` pixels.
- **Linhas e Colunas:** 1 linha única com 10 colunas (10 frames).
- **Tamanho final:** `640x64` pixels.
- **ViewBox:** `viewBox="0 0 640 64"`.
- **Orientação Direcional:** Projéteis e efeitos que possuem direção (como flechas ou bolas de fogo) devem SEMPRE ser desenhados apontando para a **direita** (0 graus no Phaser). A engine fará a rotação matemática correta no jogo (`setRotation()`).
- O fundo deve ser transparente e a arte deve usar partes vetoriais modulares em `<defs>` reutilizadas com `<use>`.

### Estilo Visual para FX e Projéteis

FX e projéteis nao devem parecer apenas circulos ou retangulos genericos. Use camadas para criar uma leitura clara do elemento, mantendo o SVG leve e previsivel.

Use quando ajudar a identidade do efeito:

- Nucleo principal, brilho externo, highlight interno, trail, particulas secundarias e dissipacao.
- `path` com curvas limpas para chamas, fumaca, folhas, sangue, sombra, vento, raios e magia organica.
- Gradientes simples para calor, gelo, veneno, luz, energia arcana ou metal brilhante.
- Strokes, opacidades e pequenas particulas para dar velocidade, impacto e direcao.
- `clipPath` ou `mask` leves para controlar brilhos e recortes.

Evite:

- Filtros pesados, blur grande, texturas complexas e milhares de nodes.
- Detalhes abaixo de 2 pixels que viram ruido ao rasterizar.
- Frames que parecem efeitos diferentes em vez de etapas do mesmo efeito.
- Trails ou particulas que vazem para fora da celula `64x64`.

### Consistencia de Animacao

Os 10 frames devem contar uma progressao visual coerente:

- Para FX de impacto: antecipacao ou surgimento, expansao, pico, fragmentacao e dissipacao.
- Para projeteis em loop: forma estavel, pulsacao, deslocamento interno de particulas e trail recorrente, sem mudar a silhueta principal.
- Para efeitos elementais: preserve o mesmo motivo visual durante todos os frames, como lingua de fogo, cristal de gelo, bolha venenosa, folha cortante, raio serrilhado, gota de sangue ou chama sombria.

Quando o FX pertence a uma criatura especifica, use a mesma paleta, elemento iconico e direcao de luz da ficha visual canonica da criatura.
