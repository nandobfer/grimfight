# GRI-239 · Navegação 01

Base: `83de5649` (S01). Produção determinística com `uv run --offline --no-project`, NumPy 2.5.5, SciPy 1.18.1, SoundFile 0.14.0 e imageio-ffmpeg 0.8.2. `SFX_SOURCE=$HOME/grimfight-maddox/sfx-piloto`, `SFX_VSCO=$HOME/dndicas-maddox/acervo-dnd-105-v2/fontes/vsco.zip`. Nove amostras CC0 verificadas. [Receita e manifestos](../../../assets-src/audio/packages/navegacao-01/).

Geração e importação isoladas: 48/48. A regeneração reproduziu os hashes WAV e MP3. Na composição inicial, o decodificador retornou amostras a mais em entrada e prontidão e houve pico de borda em `pronto-b`. Ajustei a duração e o ataque na receita antes de fixar a primeira edição. Na edição final, maior extremo absoluto 0,007981 e pico interpolado máximo −8,17 dBTP. Sem recodificação na importação. V1 intacta, inclusive os achados de borda já documentados na S01.

**Distribuição:** 284.217 bytes adicionais. Em `public/assets/audio/navegacao-01/`, cada nome abaixo recebe `-a.mp3`, `-b.mp3` e `-c.mp3`: `botao`, `opcao`, `modo`, `arena`, `heroi`, `abrir`, `fechar`, `voltar`, `confirmar`, `cancelar`, `convite`, `entrar`, `sair`, `pronto`, `aviso`, `recusa`. Catálogo: 31 famílias e 93 URLs versionadas.

**Ciclo:** o gesto em `NavigationAudio.enable` cria o contexto; `main.ts` passa `audio: { context }` e fecha o contexto no `destroy`. Sem Web Audio, `noAudio` preserva o jogo silencioso. A primeira resposta pode expirar em rede lenta ou exigir outro gesto após interrupção.

## Testes locais

Execuções individuais com `pnpm test <arquivo>`:

| Arquivo | Casos |
|---|---:|
| `__tests__/game-audio/AudioRig.test.ts` | 2 |
| `__tests__/game-audio/NavigationRig.test.ts` | 1 |
| `__tests__/game-audio/AudioLifecycle.test.ts` | 16 |
| `__tests__/game-audio/NavigationAudio.test.ts` | 13 |
| `__tests__/game-adventure/LobbyAudio.test.ts` | 5 |
| `__tests__/deployment/analytics.test.ts` | 7 |

O inventário em memória e os hashes públicos foram exercitados pelos testes de rig. Suíte completa, TypeScript, build e distribuição ficam para validação remota. A configuração de CI consultada não garante etapas explícitas de typecheck, `pnpm audio:check`, `pnpm check:assets` e `pnpm check:assets --dist`; conferir antes de integrar. A execução local usou Web Audio e tracker simulados. Ainda falta validar no navegador, PWA offline e desktop.

### Revisão 1

`NavigationAudio.test.ts` cobre retorno sem ativação transitória durante carregamento e jogo, liberação em `onended`, atrasos de variantes, recusa pelo mixer e retomada após primeiro desbloqueio pendente. `LobbyAudio.test.ts` reapresenta a mesma solicitação antes de trocar de herói e verifica os tickets.

Teste individual adicional: `node --test __tests__/game-audio/NavigationControls.browser.test.cjs` com `CHROME_PATH` apontando para o Chromium da imagem local do Playwright. Uma aba, Vite local, relógio controlado, saída do mixer simulada e sinalização interceptada. Passou o percurso pelos controles reais, incluindo silêncio durante foco, digitação e nova renderização, com uma recusa e nenhuma admissão. A audição em dispositivo real continua pendente.

### Revisão 2

`NavigationAudio.test.ts` reproduziu os dois defeitos antes da correção. Após tocar A, o retorno com cache frio solicita B e C em paralelo e toca C uma vez se B falhar. A captura de um novo gesto após `launch()` registra a falha da primeira tentativa ainda suspensa antes da retomada pelo Phaser.

### Revisão 3

Com relógio controlado, o segundo `touchstart` após `launch()` registra uma única falha antes do `resume()` simulado do Phaser. A medição permanece correta quando o prazo vence antes de `touchend`. O primeiro `touchstart` no menu não tenta desbloquear o áudio.

## Escuta do dono · pendente antes do merge

1. Em **Debug → Sons**, procurar `navegacao-01`, comparar A/B/C, repetir e parar. Verificar que a aba isola a audição.
2. Usar mouse, teclado e toque: Jogar → Torre → outro tamanho → Voltar → Aventura → outro herói. Esperado: `uiPress`, `uiMode`, `uiSelect`, `uiBack`, `uiMode`, `uiHero`. Focar opções, digitar e repetir o valor ativo em silêncio.
3. Criar convite, copiar, entrar, ficar pronto e cancelar. Verificar recusa de código, autorização negada, reserva temporária, reconexão e saída definitiva. Fechar durante cópia e conferir ausência de confirmação atrasada.
4. Abrir pausa, áudio, histórico, mapa e ficha. Confirmar e cancelar retornos. Comparar com combate ativo e acelerado, testar perda de foco, volume zero e silêncio geral. Avaliar clareza, familiaridade com a V1 e fadiga após várias repetições.
