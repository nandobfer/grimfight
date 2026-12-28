# GRI-242 · Dark Dungeon e Rei Esqueleto

## Reprodução e medições

Pacote `dark-dungeon-01`, revisão 01 de Astra. [Receita, créditos, hashes e medições](../../../assets-src/audio/packages/dark-dungeon-01/). Geração em duas pastas temporárias distintas, com `PATH=$HOME/.local/bin:$PATH`, `TMPDIR=/tmp/opencode`, `SFX_SOURCE=$HOME/grimfight-maddox/sfx-piloto` e `SFX_VSCO=$HOME/dndicas-maddox/acervo-dnd-105-v2/fontes/vsco.zip`. O rig executou `uv run --offline --no-project` com NumPy 2.5.5, SciPy 1.18.1, SoundFile 0.14.0 e ImageIO-FFmpeg 0.8.2. O conversor veio do ImageIO.

`pnpm audio:generate dark-dungeon-01` produziu os mesmos SHA-256 nas duas execuções:

| Manifesto | SHA-256 |
| --- | --- |
| `sources.json` (pares WAV/MP3) | `c804447e9cc33dffc64864e74dbe73a394ecc35d1eeebfce17f79d15dc4af30c` |
| `conferencia.json` (amostras, seeds e medições) | `f202d619ca176431fade44f2bfeea4e878fcb20285c34a9e48505b18dff94f65` |

Importação com `SFX_DUNGEON=/tmp/opencode/grim-dark-dungeon-01-vadtPp pnpm audio:import dark-dungeon-01`: 72/72, cópia sem recodificação. `AudioRig.test.ts` comparou hashes, tamanho, duração e URLs versionadas das 345 saídas, incluindo 45 do piloto e 228 de combate universal. Ouro e raio permanecem nas revisões anteriores.

- 24 famílias × 3 variantes. 2.208.402 bytes comprimidos, 105,96 s estéreo a 44,1 kHz. Em Float32 seriam 35,65 MiB para todas; o cache sob demanda mantém o teto de 24 MiB. Vento mais pressão ocupam cerca de 5,05 MiB nessa taxa, além das demais vozes.
- Pico interpolado de −5,93 a −4,63 dBTP. Início até 4,63 ms; maior silêncio final de 308,44 ms em `drip-a`. Nenhum alerta de extremo na importação nova. Os bancos, ZIPs e WAV ficaram fora do repositório.
- Nove loops medidos após decodificação. Diferença máxima na emenda: 0,011057 em vento, 0,009283 em pressão e 0,047784 em fogo. Todas dentro do percentil 99,99 das diferenças internas de cada trecho. Ouvir especialmente `embers-a` em repetição.

## Mapa e escuta

1. **Debug → Sons**: buscar `dark-dungeon-01`. Comparar A/B/C e repetir individualmente `cavern`, `embers` e `tension`. Caminhar na entrada e até o corredor, voltar e cruzar uma porta. Escutar os passos de pedra, o fogo localizado, as gotas e as correntes esparsas. Parar contra a parede e conferir silêncio dos passos. A presença depende de inimigo próximo e visível.
2. **Aventura**: abrir `/?preview=expedition`, iniciar expedição nova, Dark Dungeon, **Pequena**, andar **1**. A composição procedural testada com seed **42** traz o Rei com Execução real, Golpe real e Decreto do Rei. Repetir com **105** para Sepultura profana. Usar **Antessala**, reunir o grupo e confirmar entrada na sala do chefe. Para aumentar a concorrência sonora usar **Grupo completo** e **Equipamentos** antes do confronto.
3. Ouvir separadamente aviso, preparação, impacto e dissipação. Identificar a trava e a bigorna do Golpe, o gongo e o metal do Decreto, as fissuras e os fragmentos da Sepultura e a lâmina da Execução. Verificar clareza antes da resolução, esquiva, fúria, retorno à exploração após vitória e silêncio na descida.
4. **Torre**: alternar preparação e combate na Masmorra. Comparar avisos do Rei em grupo nas velocidades normal e acelerada. Pausar durante a preparação, retomar e encerrar a rodada. Conferir que nenhum impacto cancelado reaparece.

## Validação

Arquivos executados individualmente com `pnpm exec vitest run`:

| Arquivo | Testes aprovados |
| --- | ---: |
| `__tests__/game-audio/DungeonAudio.test.ts` | 4 |
| `__tests__/game-audio/DungeonAudioReplication.test.ts` | 2 |
| `__tests__/game-audio/BossStrikeAudio.test.ts` | 4 |
| `__tests__/game-audio/AudioLifecycle.test.ts` | 21 |
| `__tests__/game-audio/AudioRig.test.ts` | 3 |
| `__tests__/game-audio/PilotCombatAudio.test.ts` | 35 |
| `__tests__/game-adventure/AdventurePartyMultiplayer.test.ts` | 16 |
| `__tests__/deployment/analytics.test.ts` | 9 |

Web Audio e mensagens simulados. Sem sessão real de múltiplos jogadores, medição de desempenho em aparelho ou avaliação auditiva. A réplica usa a janela restante recebida e o relógio local; a latência anterior ao primeiro pacote não é mensurada.

O workflow `ci-cd.yml` contempla Vitest em quatro partes, Chromium e build Docker com Vite. Não encontrei etapas explícitas para `tsc`, `pnpm audio:check` ou `pnpm check:assets`. Suíte completa, build e essas verificações ficam para a validação remota. Pendente antes da integração: resultado do CI e parecer do dono sobre timbre, intensidade, emendas, fadiga, duração e diferenciação dos avisos.
