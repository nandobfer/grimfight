# GRI-274 · Remulo

[Retrato ampliado](remulo-portrait-4x.png) · [Tamanhos](remulo-portrait-sizes.png) · [Quadros em 1×](remulo-sheet-1x.png) · [Quadros em 4×](remulo-sheet-4x.png)

O exportador produziu um atlas de 1324 × 1318 para Remulo, com cerca de 6,7 MiB em RGBA. Os gestos de metamorfose são três amostras de conjuração por direção de cada visual. A essência usa o orbe do disparo. No quadro lógico de 64 px, o núcleo está em (32, 32), com raio de colisão 5 e deslocamento (27, 27). Unidades adjacentes, invocações e outros alvos que cruzem o voo não substituem o alvo registrado.

## Cenários de conferência

1. Na preparação da Torre, selecione `remulo` no debug de personagens. Com vagas disponíveis, use **Memória Genética** para incluir Abel, Kirido e Jacrost. Deixe os aliados na frente e confira na ficha a ordem das baixas. Observe duas conjurações e compare os ataques preparados. Use **Cleric 6** em uma formação com espaço suficiente para conferir a sinergia.
2. Contra arqueiros, piromantes e criomantes, observe o disparo contra outro aliado, a abóbora e o aviso antes e durante Belzebu. Verifique também a recuperação do chefe após absorver um especial e a continuidade dos ataques básicos.
3. Na Aventura, selecione Remulo ou recrute-o por afinidade. Salve durante uma metamorfose, continue, confira a vida e o cursor da fila e saia do combate. No convidado, confira a trajetória de sucção após reconectar.

## Verificações no servidor

### Correção v2 — combate automático

Antes da correção, com o alvo sempre ao alcance, houve uma abertura de Belzebu e nenhuma reprodução. A morte local antes do primeiro contato individual deixou o repertório vazio. Os dois casos passaram após as correções.

Em `RemuloAutoCast`, o relógio de combate marcou a morte de Abel e o registro aos **50 ms**, durante o primeiro básico. Com d20 controlado em 20, vida máxima/AD/AP passaram de **400/25/50** para **950/60/100**. A regeneração foi acelerada durante um quadro para encher a primeira barra durante o ataque. O simulador entregou os quadros da animação e o impacto antes da primeira conjuração, no mesmo instante do relógio. Cada abertura zerou a mana e publicou um `cast` e um `creature-cast`.

| Ciclo | Mana cheia (ms) | Belzebu (ms) | Início de Penitência (ms) | Fila liberada (ms) |
|---|---:|---:|---:|---:|
| 1 | 100 | 100 | 450 | 1.050 |
| 2 | 1.500 | 2.100 | 2.450 | 3.050 |
| 3 | 3.500 | 4.100 | 4.450 | 5.050 |

Resultados individuais: `RemuloAssimilation` 16, `RemuloAutoCast` 1, `RemuloMemorySequence` 2, `RemuloReplays` 130, `AdventureRemuloCombat` 4, `AdventureRemuloResume` 15, `RemuloAssimilationFx` 1, `RemuloRig` 2. Total: 171 aprovados. Os testes de Aventura usam `support/godric`, que inicializa `Game` com Phaser simulado antes dos módulos dependentes.

O catálogo das 40 ativas passou por morte, duas conjurações e liberação dos bloqueios, com alvo mantido e com perda de alvo na segunda sequência. A simulação usa temporizadores e tweens controlados. Os casos condicionais podem avançar sem efeito. Há verificações de resultados específicos, mas a matriz não mede a equivalência de cada efeito em todas as posturas. O Node avisou sobre ouvintes simultâneos em `RemuloReplays`. As verificações de limpeza do EventBus passaram.

Ao remover a sincronização de escala da silhueta, o teste falhou (escala 1 em vez de 2). Restaurada a sincronização, passou com os mesmos sprites e a contagem inicial de ouvintes após o descarte. Faltam a inspeção renderizada dos cenários acima, incluindo alvo resistente e morte da linha de frente antes do primeiro ataque na Aventura, e o cooperativo real. Sem navegador local. Suíte completa, tipos e build ficam para o GitHub Actions.

### Entrega inicial e revisões anteriores

Cada arquivo foi executado isoladamente com `pnpm exec vitest run`:

| Arquivo | Casos aprovados |
| --- | ---: |
| `__tests__/game-creatures/RemuloAssimilation.test.ts` | 15 |
| `__tests__/game-creatures/RemuloReplays.test.ts` | 50 |
| `__tests__/game-adventure/AdventureRemuloResume.test.ts` | 15 |
| `__tests__/game-adventure/AdventureA14Roster.test.ts` | 1 |
| `__tests__/creature-rig/RemuloRig.test.ts` | 2 |

Na primeira revisão, os três primeiros arquivos passaram novamente (70 casos). As regressões cobrem Slam e ruptura da abóbora, grupo do vórtice após troca de alvo e retomada, duas colheitas separadas por um acerto e uma terceira sem esporos, cura do clone pela IA da Aventura, janela e retomada de Aurora, expiração de Eclipse com outro escudo e primeiro ataque após desengajar com Fervor. Os demais resultados são da entrega inicial.

Na segunda revisão, apenas `RemuloReplays` e `AdventureRemuloResume` foram executados (60 casos aprovados). Antes da correção, o orbe não plantava o primeiro esporo após a morte de Bolor sem colônias e Belzebu escolhia B nas ordens B e B→A. Agora o impacto permite a Colheita com dano e cura. Sem mira e com contato em A, o vórtice protege contra A nas ordens B, B→A e A→B, mesmo com B mais perto. O vínculo pelo mestre sobrevive à retomada e expira ao desengajar.

Na terceira revisão, os mesmos dois arquivos passaram em 63 casos. Antes das correções, um corte de Rukia plantava um esporo e Belzebu mantinha A mesmo após a última morte sem ameaça pendente. Agora o corte causa dano sem plantar, o orbe continua plantando e o vórtice absorve o disparo de B antes do desengajamento. Se A ainda tiver um disparo em voo, a prioridade continua com A.

Na quarta revisão, `AdventureRemuloResume` passou nos 15 casos. Com dois disparos de `Arrow`, o teste aciona o callback de colisão da parede registrado na física simulada. Antes da correção, a flecha cravada mantinha a prioridade de A. Agora seu corpo e colisões ficam desativados, o fade continua e Belzebu absorve a flecha de B. Sem colisão, o disparo em voo de A mantém a prioridade.

### Plano v2 — revisão adversarial 1

- `__tests__/game-adventure/AdventureRemuloResume.test.ts` (18/18): o checkpoint de Aurora com `orbs: []` de Banguelo falhava na validação do doador. Agora passa por `AdventurePersistence.write` e `read`, sem repetir Eclipse e com um único segundo contato. A Égide copiada registrava o escudo inicial após dano parcial; agora a expiração preserva o escudo aliado, inclusive após retomada. A réplica mantinha a sucção após a morte; o quadro de morte agora limpa vórtice, sucções, essências e acompanhamento. Reapresentar os mesmos IDs após reviver não recria os efeitos. Também foi verificada a captura de Shadow Strike retomado.
- `__tests__/game-creatures/RemuloAssimilation.test.ts` (20/20): antes da correção, nenhuma das quatro combinações de modo e ordem de abertura produziu sucção. Agora Belzebu cancela a investida contra outro aliado antes do impacto na Torre e na Aventura, inclusive quando o golpe já estava em curso. Fora da janela, a próxima investida acerta normalmente.

Os testes usam o Phaser simulado de `support/godric`, que carrega `Game` antes dos módulos da Aventura. A replicação usa dois pares locais em memória; a aparência em jogo renderizado e a conexão real continuam pendentes.

### Plano v2 — revisão adversarial 2

F5: antes da correção, nas ordens Maximus → Edno e Edno → Maximus, um golpe inteiramente absorvido pela Égide esgotou também o saldo de 90 da Legião, elevou a formação de 2 para 8 e disparou a ordem de investida. Após a correção, o primeiro golpe preservou o saldo, a formação e a guarda. O segundo esgotou a Égide e debitou da Legião somente o excedente. `__tests__/game-adventure/AdventureRemuloResume.test.ts`: 20/20.

O suporte `godric` inicializa a cena com Phaser simulado antes dos registries dependentes. Os 40 casos parametrizados verificam entrada na sequência, captura de estado, identidade e descarte. O aviso de listeners simultâneos aparece na salva de Lucio; a contagem do EventBus volta ao valor inicial em cada caso. Abel e Kirido foram exercitados juntos em duas conjurações. A retomada de Jacrost preservou a fase anterior ao impacto sem nova conjuração.

Ao remover em conjunto a restrição de alvo, a conversão do raio, a sincronização de escala e profundidade e o cancelamento lógico, seis testes falharam. Após restaurar o código, os 13 passaram. `pnpm atlas:creatures --check`, `pnpm atlas:fx --check` e `pnpm check:assets` passaram.

Ainda falta comparar os resultados finais de cada ativa com o doador em todas as posturas, verificar todas as famílias de ameaça e testar os cenários acima em jogo renderizado e em cooperativo real. As folhas são saídas do exportador. Não houve captura de navegador. Suíte completa, TypeScript e build ficam para o GitHub Actions.
