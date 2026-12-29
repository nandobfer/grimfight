# GRI-260 · Música regional S25

Base `e38205e3` com S22 `50a1d565` e S23 `68572bae`. Sem S24 ou S26 no catálogo dessa base. **Integração pendente:** A1 (direitos para cada uma das cinco matrizes, adaptação, atribuição, distribuição e Steam) e A2 (parecer do dono sobre as cinco faixas em jogo). O acervo marca apenas Aquilo que Desperta como aprovada internamente. Nenhuma faixa ou bloco S25 foi distribuído.

**Integração com a S24 (`main`):** as duas trilhas convivem no mesmo catálogo, seletor privado e telemetria (`music-s24` e `music-s25` separados). A escuta privada usa a conferência compartilhada, que aceita uma ou mais faixas completas. A Torre passou a tocar, mesmo sem S22, as faixas já liberadas do catálogo, como King of the Dead, conforme a S24.

## Conferência offline

[Receita e caminhos de entrada](../../../assets-src/audio/music/s25/README.md). `uv --offline`, cache `/tmp/opencode/gri257-uv`, versões do Music Rig e conversor de `imageio-ffmpeg`. A primeira tentativa exigia o arquivo de afinação da orquestra. A medição EBU foi isolada para trabalhar com os WAV existentes. Duas gerações em `~/grimfight-maddox/gri-260-r2` e `~/grimfight-maddox/gri-260-r3`, sem alterar o acervo. MP3 originais conferidos por nome, tamanho e hash; duração conferida pela matriz. WAV estéreo a 44,1 kHz, hashes completos em `S25Blocks.json`.

Cada geração produziu cinco faixas e 202 blocos. Tamanhos e SHA-256 dos 404 arquivos conferidos. Ambos os manifestos: `5858fd4f5dfb6a9f962aa97ac0e5f2d5eb9993f4f546823ab9233226ec8f8dae`. SHA-256 da listagem `sha256sum` dos três manifestos anteriores e dos blocos públicos antes e depois: `f31e923cbd9e2562f2d3183bb4eba69dbeb717ddbe1fa0e60c6e5704344aab04`.

| Gravação / prefixo | Blocos | s | LUFS | LRA | dBTP | Salto no loop / máximo |
|---|---:|---:|---:|---:|---:|---:|
| O Sepulcro dos Reis · `sepulchre` | 42 | 330,02 | −18,7 | 5,5 | −5,6 | 0,01414 / 0,02885 |
| A Catedral dos Condenados · `condemned` | 45 | 352,52 | −18,7 | 6,0 | −5,7 | 0,00053 / 0,01571 |
| O Senhor da Noite · `nightLord` | 35 | 274,47 | −18,7 | 2,4 | −4,8 | 0,00946 / 0,02330 |
| O Cântico dos Afogados · `drowned` | 44 | 340,04 | −18,8 | 3,3 | −6,1 | 0,00435 / 0,01972 |
| Aquilo que Desperta · `awakening` | 36 | 281,67 | −18,7 | 7,4 | −5,6 | 0,00247 / 0,02636 |

Medições sobre os blocos remontados sem margens. Salto = maior diferença absoluta entre amostras adjacentes dos dois canais na junção, em escala linear. Nenhuma janela inteiramente nula de aproximadamente 100 ms. Loops integrais preservados, inclusive a borda de Sepulcro, que merece atenção na escuta. Ganho unitário inicial. Julgamento de emendas, fadiga e equilíbrio com avisos em aberto.

## Testes individuais

`pnpm exec vitest run` com um caminho por execução. 46 testes passaram:

| Arquivo | Casos |
|---|---:|
| `__tests__/game-audio/S25MusicCatalog.test.ts` | 6, incluindo os arquivos privados reais no seletor simulado e as quatro seeds |
| `__tests__/game-audio/ThematicMusicState.test.ts` | 1 |
| `__tests__/game-audio/TowerMusic.test.ts` | 15 |
| `__tests__/game-audio/TowerMusicState.test.ts` | 1 |
| `__tests__/game-audio/AdventureMusic.test.ts` | 4 |
| `__tests__/game-audio/AdventureMusicCatalog.test.ts` | 3 |
| `__tests__/game-audio/AdventureMusicReplication.test.ts` | 5 |
| `__tests__/game-audio/S25MusicLifecycle.test.ts` | 3 |
| `__tests__/deployment/S25MusicAnalytics.test.ts` | 5 |
| `__tests__/pwa/MusicPackage.test.ts` | 3 |

Web Audio e telemetria simulados. O teste de replicação emitiu aviso preexistente de `stopFlightSound` duplicado em `Projectile.ts`. Suíte completa, TypeScript, build, verificações globais do Music Rig, inventário, PWA e desktop ficam para GitHub Actions.

## Revisão adversarial 1

Executados individualmente com Vitest, 33 casos aprovados:

- `__tests__/game-audio/AdventureMusic.test.ts` (8): preparo regional com leitura controlada, cancelamento de voto, início síncrono com bloco pronto para Lich e Devorador, seleção trocada e fallback indevido.
- `__tests__/game-audio/TowerMusic.test.ts` (17): Rei Esqueleto sem S22 mantém King of the Dead (comportamento integrado da S24), categoria da arena preservada em seleção incorreta ou ausente.
- `__tests__/deployment/S25MusicAnalytics.test.ts` (8): interrupções anteriores ao início atravessam a janela e são consolidadas com a entrada ou descartadas no cancelamento.

O tempo de entrada em dispositivos reais segue sujeito à leitura e à decodificação se o confronto começar antes do preparo. A1 e A2 seguem pendentes.

## Revisão adversarial 2

Antes da correção, o teste do convidado distante falhou nas duas regiões e a retomada incorreta da Catedral emitiu `start` na Aventura. Depois das correções, 34 casos passaram em execuções individuais:

- `__tests__/game-audio/AdventureMusicReplication.test.ts` (7): com `near: false`, a lista `ready` recebida pelo convidado abre a preparação mesmo vazia. O cancelamento libera o bloco sem consultar a espécie. Solo e anfitrião continuam usando a votação local.
- `__tests__/game-audio/AdventureMusic.test.ts` (9) e `__tests__/game-audio/TowerMusic.test.ts` (18): com as duas faixas habilitadas na simulação, tocar Catedral na vez de Sepulcro, pausar e retomar mantém a divergência até o fim do período. A preparação seguinte pode registrar um início correto.

## Escuta pendente

Em HTTPS ou localhost, durante a partida, abrir **Debug → Sons → Escuta privada** e selecionar os 202 MP3 de `~/grimfight-maddox/gri-260-r2/music/` em uma cópia privada local. Para escuta individual, selecionar todos os blocos do prefixo desejado. Testar loop, pausa e retomada; fechar Sons para retornar à partida. Ao voltar ao menu, repetir a seleção.

- Aventura: `/?preview=expedition`, Pequena, andar 1. Necrópole: `20` e `47279` (Lich). Vazio Abissal: `1327` e `4788` (Devorador). Comparar suspeita, luta, recuperação, comerciante e portão. Em **Antessala → E → Enfrentar**, ouvir entrada, avisos e fúria. Conferir vitória, derrota e descida.
- Torre: `/`, selecionar cada arena, manter a mesma seed visual durante a comparação. Alternar preparação, lutas curtas e prorrogação, testar pausa, perda de foco, resolução interrompida e troca de tema. Comparar promovido, Lich e Devorador. Sem as tomadas da S22, os trechos convencionais podem ficar só com ambiente e efeitos.
- Registrar aqui por modalidade e região a configuração real, tamanho, andar, seed e encontro da Torre, parecer sobre cada gravação, bordas, fades, prioridades e ressalvas. Nenhuma escuta humana ou sessão de navegador foi realizada nesta etapa.
