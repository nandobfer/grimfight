# GRI-253 · Música adaptativa da Aventura

Base S21 e S22 integradas. Aventura e Torre compartilham `bossThemes`: o Rei Esqueleto toca King of the Dead nos dois modos; sem tema, a Aventura usa No Way Back e a Torre usa Até o Último Homem (a Torre segue em escuta privada). Créditos, PWA e verificação de assets já consomem o catálogo filtrado. Sem mudança de save, protocolo, sorteios ou balanceamento.

## Produção e medições

Tomada `~/grimfight-maddox/gri-253-r1/`, gerada com `pnpm music:generate s23` e importada por `pnpm music:import s23`. O cache padrão estava vazio. Usei `UV_CACHE_DIR=/tmp/opencode/gri253-uv` (cópia local do cache da S22), `PATH=$HOME/.local/bin:$PATH`, `uv run --offline --no-project` com numpy 2.5.5, scipy 1.18.1, soundfile 0.14.0 e imageio-ffmpeg 0.8.2. Conversor do pacote, sem instalação online.

- `SFX_VSCO=~/dndicas-maddox/acervo-dnd-105-v2/fontes/vsco.zip`: SHA-256 `aa94aaf77fadd5f893654eab905ac3df218c3037a6a2ab6f1b587d4d573bea38`.
- `MUSIC_V3=~/dndicas-maddox/acervo-dnd-105-v3/`: `entrega/v3-11-passos-na-escuridao.mp3`, 11.160.500 bytes, SHA-256 `7c1f7b2d3f0216011a4a9419a9a1c1ea19f836ce3b72b6653093c9cd3b64e13c`. Matriz `masters/v3-11-passos-na-escuridao.wav`, SHA-256 `cc931dd852a3c15d03812aca924229ab1af6c8a15a00affbb35cf3266b27cb94`. Acervo lido sem alterações.
- [Manifesto gerado](../../../src/game/systems/Audio/AdventureBlocks.json): SHA-256 de todas as matrizes e blocos, margens, início e quantidade de amostras. As duas inéditas somam 54 MP3 públicos; os 45 de Passos ficam privados.

Blocos decodificados, estéreo 44,1 kHz. Δ é a maior diferença absoluta entre amostras adjacentes dos dois canais na volta e nas junções, em escala linear.

| Faixa | s | LUFS | LRA | dBTP | bytes | Δ volta | Δ máximo |
|---|---:|---:|---:|---:|---:|---:|---:|
| No Way Back | 171,621 | −18,8 | 3,6 | −5,4 | 4.433.385 | 0,00609 | 0,02765 |
| King of the Dead | 245,668 | −18,7 | 4,2 | −6,1 | 6.353.493 | 0,00675 | 0,01525 |
| Passos na Escuridão | 348,709 | −18,8 | 4,7 | −4,8 | 9.012.889 | 0,00274 | 0,03033 |

O exportador conferiu duração, valores finitos, picos e ausência de janelas inteiras de zeros de aproximadamente 100 ms. A escuta das emendas ainda está pendente. Mantive a forma de 68 compassos de No Way Back, cerca de oito segundos abaixo da meta inicial de três minutos. O motivo de Oath retorna em Break e Crown. No Way Back alterna pulsação 3+3+2 e compassos de sete subdivisões; King of the Dead contrasta a marcha grave com uma seção ternária.

## Testes locais

Vitest por arquivo, um caminho por comando. Total: 103 testes aprovados. O simulador de decodificação inicialmente confundiu blocos de mesmo tamanho da S21 e S23. Passei a identificá-los por SHA-256 e repeti os testes afetados.

| Arquivo | Passaram |
|---|---:|
| `__tests__/game-audio/AdventureMusicState.test.ts` | 4 |
| `__tests__/game-audio/AdventureMusic.test.ts` | 2 |
| `__tests__/game-audio/AdventureMusicReplication.test.ts` | 1 |
| `__tests__/game-audio/AdventureMusicCatalog.test.ts` | 2 |
| `__tests__/game-audio/AdventureMusicLifecycle.test.ts` | 5 |
| `__tests__/game-audio/MusicCatalog.test.ts` | 1 |
| `__tests__/game-audio/MusicDirector.test.ts` | 4 |
| `__tests__/game-audio/MusicPlayer.test.ts` | 8 |
| `__tests__/game-audio/AudioSession.test.ts` | 1 |
| `__tests__/game-audio/AudioLifecycle.test.ts` | 36 |
| `__tests__/deployment/analytics.test.ts` | 14 |
| `__tests__/pwa/MusicPackage.test.ts` | 2 |
| `__tests__/desktop/ContentUpdate.test.ts` | 23 |

Web Audio e rede simulados. Na réplica, `arrowHit` do inimigo 0 contra o herói 1, ocorrência 2, passou uma vez; invisibilidade, vítima inválida, ocorrência inválida, atraso, repetição e sincronização descartaram os demais sinais musicais. A derrota conserva a promoção da última morte em `result("defeat","death")` antes de `idle` e pausa, com `clear(true)` preservando a voz. O encerramento musical só descarta os players de música. O teste de transições usa uma faixa pública no lugar da fonte privada; a escuta real segue pendente.

GitHub Actions pendente: suíte completa, TypeScript, build, `music:check`, inventários público e dist, regressões gerais PWA e desktop. Sem push ou PR nesta etapa.

## Revisão adversarial · rodada 1

- **F1:** integração local da S20 e da atualização da S04 até `61bb8124`. A descrição inicial de derrota acima foi substituída: `terminal(party)` escolhe a morte recente de um integrante ou `gameOver`; restauração usa `suppressedResult("restore")`. A trilha fecha antes de `idle` e pausa. A pausa da cena preserva apenas a voz terminal; a vitória e decodificações pendentes são canceladas. O descarte encerra a trilha e cancela a progressão.
- **F2:** no teste, o dano sombrio de Dranho usa `CreatureCombat.takeDamage` sem ataque básico nem emissão de som. O impacto do ator 0 na vítima 1 só alimenta a música após confirmação do quadro e visibilidade de ambos. Três contatos visíveis iniciaram No Way Back; contato oculto, duplicatas, pacote anterior à sincronização e índice inválido foram ignorados pela música.
- **F3:** os dois quadros integrais de suspensão e retomada limpam eventos atrasados. A faixa continua no cursor de 2 s após 40 s de pausa, com um encontro elegível. Perder o vínculo limpa o confronto.
- **F4:** o coletor só aceita cobertura para uma elegibilidade aceita do mesmo encontro. A identidade é local e não entra no resumo. Início offline seguido de reprodução online: zero elegíveis e zero cobertos. Início online seguido de reprodução na janela seguinte: um elegível e um coberto.

Vitest individual nesta rodada: `__tests__/game-audio/AudioLifecycle.test.ts` (59), `__tests__/game-audio/AdventureProgressionAudio.test.ts` (11), `__tests__/game-audio/AdventureMusicReplication.test.ts` (3), `__tests__/game-audio/AdventureMusic.test.ts` (2), `__tests__/game-audio/AdventureMusicLifecycle.test.ts` (5), `__tests__/deployment/analytics.test.ts` (17). Total: 97. Suíte completa, TypeScript e build ficam para o GitHub Actions.

## Revisão adversarial · rodada 2

**F5:** com a elegibilidade enviada na janela A e a janela B descartada por `pagehide` offline, a reprodução após o retorno online registrava zero coberturas antes da correção. Agora o total é um elegível e uma cobertura. Quando a própria elegibilidade pertence à janela descartada, ambos ficam em zero. A associação entre encontro e janela permanece local.

Vitest individual: `__tests__/deployment/analytics.test.ts` — 18 testes aprovados. Suíte completa, TypeScript e build reservados ao GitHub Actions.

## Pendências humanas

1. **A1:** o relatório V3 traz `approved: false`. Confirmar permissão e crédito de Passos antes de promover a gravação ao pacote público.
2. **A2:** em `/?preview=expedition`, Aventura → Dark Dungeon → Pequena → andar 1 → seed 42. Em Debug → Sons, selecionar juntos os 45 `music/steps-*.mp3` da pasta privada por HTTPS ou localhost. Ouvir as três faixas e as voltas. Fechar Sons, explorar, interromper um contato breve, enfrentar um grupo e reencontrar inimigos durante a recuperação. Conferir Comércio, portão oculto e descoberto, votação, entrada do Rei, fúria e avisos. Vencer, coletar, descer; repetir com pausa e derrota. Avaliar identidade, contraste, fadiga, equilíbrio com efeitos, continuidade e duração da perseguição. Sem aprovação artística nesta etapa.
