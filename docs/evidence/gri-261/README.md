# GRI-261 · escuta privada S26

**Pendente para integração:** D5 (direitos e atribuição de cada gravação, adaptação e uso comercial) e D6 (parecer do dono ouvindo as seis faixas em jogo, inclusive os títulos provisórios, loops, balanço e clareza dos avisos). Nenhum parecer artístico registrado. Sem avaliação auditiva em navegador ou desktop nesta rodada.

Base `e38205e3`, com S22 `50a1d565`, S23 `68572bae` e os efeitos especializados de S14, S15 e S16. Sem S24/S25 nessa base. A tomada r1 está em `~/grimfight-maddox/gri-261-r1/`, fora do Git. [Receita](../../../assets-src/audio/music/s26/README.md). Cache offline `UV_CACHE_DIR=/tmp/opencode/gri261-uv`, Python 3.14.4, numpy 2.5.5, scipy 1.18.1, soundfile 0.14.0 e imageio-ffmpeg 0.8.2. VSCO 2 CE CC0, SHA-256 `aa94aaf77fadd5f893654eab905ac3df218c3037a6a2ab6f1b587d4d573bea38`.

## Tomada e mapa de eventos

| Ambiente / espécie | Faixa r1 (prefixo) | s | Blocos | Bytes | LUFS-I | LRA | dBTP | Δ loop / máximo |
|---|---|---:|---:|---:|---:|---:|---:|---|
| Trono | Throne of Damnation (`throne`) | 183,667 | 24 | 4751328 | −18,8 | 3,8 | −5,6 | 0,00180 / 0,01540 |
| Arquidemônio | Lord of Hell (`lord`) | 155,364 | 20 | 4014506 | −18,8 | 4,7 | −5,1 | 0,00233 / 0,02963 |
| Templo | Onde Dormem os Magos (`mages`) | 324,770 | 42 | 8395227 | −18,7 | 3,3 | −6,3 | 0,00807 / 0,02133 |
| Serafim | The Fallen Angel (`angel`) | 178,244 | 23 | 4607090 | −18,8 | 5,1 | −6,8 | 0,01575 / 0,03431 |
| Covil | Onde a Luz Não Alcança (`depths`) | 322,936 | 41 | 8336880 | −18,7 | 5,8 | −5,9 | 0,00195 / 0,01402 |
| Dragão Ancião | A Ira do Dragão Ancião (`dragon`) | 280,971 | 36 | 7258335 | −18,7 | 4,0 | −5,0 | 0,01546 / 0,02946 |

Medição dos MP3 decodificados e remontados sem as margens, estéreo a 44,1 kHz. Δ é a diferença absoluta entre amostras adjacentes na volta ao início e o máximo entre as junções, incluindo a volta, no pior canal. Sem janela inteiramente nula na divisão em aproximadamente 100 ms. Ouvir especialmente as emendas de `angel` e `dragon`. `pnpm music:import s26`: **0 faixas, 0 blocos públicos**. Os 186 blocos privados passaram por validação de tamanho e SHA-256 e pela anexação local no teste.

Na Torre a área acompanha a preparação e volta pelo cursor da run. A rotação comum, prorrogação e resultados dependem da disponibilidade da S22. Na Aventura, pressão e combate comum preservam a S23; a vitória devolve a exploração reduzida. Nas duas modalidades a espécie decide a música do confronto. A votação não antecipa o chefe. O aviso visível protege a música até a resolução ou interrupção do último preparo audível.

## Integridade

SHA-256 das matrizes WAV r1 (as três V3 são cópias exatas de `masters/`):

```text
throne  9c2705b41ca49bbef4ebd0419247dcff40a531b4f2396e89d836f60e96e15987
lord    42d0cb44159dca0fb2f253ec73668412ee7e0f4a7e966a9399549fd7971a4230
angel   9a20aa06d6bc8ab6bd3bcb15de09f097dd954556c1e62e6db671df01c472e4e7
mages   cb304485d7f559eff759fb1197460cc020315a502b7e7838bab242bb3c394e20
depths  c466b7a44d50a3d50016fbce92e720e158ed2ceffee490e31ee8a3cb3ecb461e
dragon  2cfc69fef1e5a9e79e80ff55170e0c38fce68aae5042569abd2d541394364ea2
```

Sete Mundos V3: `library.json` conferido contra `entrega/`, bytes MP3 / WAV e SHA-256 do MP3:

```text
v3-05-onde-dormem-os-magos.mp3   10394799 / 85934186  9fc90bd92af7f5dc04a17ef795955192fb67e80482a0d705f7cd0b882e68a833
v3-09-onde-a-luz-nao-alcanca.mp3 10336288 / 85448960  f5499559d7ddf5434045a33debb1992e3b3bdd6c6c84b588de69c88702a5bcef
07-a-ira-do-dragao-anciao.mp3     8992967 / 74344850  8e0e5d372e21d3939813ff937e31a086f5d4702239a329c4617d70d3308de00c
```

Manifestos anteriores com SHA-256 idêntico antes e depois; sem alteração em `public/`:

```text
MusicBlocks      890c026e43937fdf3cbff36f1cbc032ee9ee68146c6b0f785087677ea7755df1
TowerBlocks      775ee34f29d609b03adc11d332afbd04b2adc56c36298ded0c7d5bdf2e43d811
AdventureBlocks  28d0ab25cf5c80489918ddaa7c70eb8ff43f9210b7e56f99ce7f204fa5af8647
S26Blocks (novo) 63fb11216e44f5f56760f2c1d33cf59a751f49910b9afd0782de931401fb3337
```

## Escuta pelo dono

Em HTTPS ou localhost, abra **Debug → Sons → Escuta privada**. Selecione juntos os MP3 de `music/` da tomada, ou todos de um prefixo. Para ouvir individualmente, selecione a faixa, pause, continue e compare a volta do loop. Feche o debug para voltar ao jogo. Ao voltar ao menu, anexe de novo na próxima partida.

1. `/?preview=expedition` → Jogar → Aventura → Expedição → tema → Pequena, andar 1 → Grupo completo → Antessala → E → Enfrentar. Espécies e ataques confirmados pelo gerador: Trono 415 (Investida Infernal), Templo 1483 (Juízo da Luz), Covil 108 (Sopro do Ancião) e 133 (Chuva de Brasas). Compare o preparo do Sopro com a orquestra em intensidade alta. Ouvir também Égide, mordida e varredura. Para exploração, partir da entrada: Trono 76, Templo 6910, Covil 186, referências das entregas anteriores.
2. Torre Infinita → cada arena: registrar tamanho, seed, andar e encontro no parecer. Comparar preparação, compras, duas rodadas curtas, prorrogação, chefe, pausa durante aviso, vitória, derrota e continuação do save. Para ouvir também a S22, usar sua configuração privada. Restam as execuções manuais e o registro dos cenários da Torre.
3. Registrar por faixa: aprovada, ressalvas ou pendente, com cenário e trecho. Confirmar junções, fadiga, identidade, dinâmica, equilíbrio com interface e ambientes. Não houve liberação pública.

## Testes individuais

`pnpm test <caminho>` por arquivo, com `--config.verify-deps-before-run=false` no pnpm; `S26_TAKE` apontou à tomada real no teste de catálogo. Reprodução e relógio simulados.

| Caminho | Passaram |
|---|---:|
| `__tests__/game-audio/S26MusicCatalog.test.ts` | 1 |
| `__tests__/game-audio/S26TowerMusic.test.ts` | 4 |
| `__tests__/game-audio/S26AdventureMusic.test.ts` | 4 |
| `__tests__/game-audio/S26MusicTransitions.test.ts` | 2 |
| `__tests__/game-audio/S26MusicWarnings.test.ts` | 3 |
| `__tests__/game-audio/AdventureMusicCatalog.test.ts` | 2 |
| `__tests__/game-audio/AdventureMusicReplication.test.ts` | 5 |
| `__tests__/deployment/analytics.test.ts` | 25 |
| `__tests__/pwa/MusicPackage.test.ts` | 3 |
| `__tests__/desktop/ContentUpdate.test.ts` | 23 |

GitHub Actions pendente: suíte completa, TypeScript, build e verificações globais. O Vite avisou sobre `stopFlightSound` duplicado em `Projectile.ts` da base. [Leitura da telemetria e limites](../../music-rig.md). Não há tráfego de avaliação privada da S26 para medir cobertura pública.

### Revisão 1 · F1–F4

Execuções individuais com `pnpm test`:

- `__tests__/game-audio/S26TowerMusic.test.ts` (9/9): validação local concluída após fechar o debug, Rei Esqueleto com e sem S22 e perda do vínculo do Dragão com silêncio ou alternativa.
- `__tests__/game-audio/S26AdventureMusic.test.ts` (6/6): vínculo do Dragão ausente com `flight` já tocando gera uma entrada elegível e uma falha. A reconexão ao Serafim retoma a reprodução com uma única entrada e um único acerto.
- `__tests__/game-audio/S26MusicTransitions.test.ts` (2/2): pausa, falha, retomada, cancelamento e resposta atrasada.

Os cenários de telemetria simularam a liberação apenas durante os testes. D5 e D6 continuam pendentes.

### Revisão 2 · F5

`pnpm test __tests__/game-audio/S26TowerMusic.test.ts`: antes da correção, fechar o debug duplicava `eligible` e `selection_failed` na mesma luta contra o Dragão Ancião, tanto em silêncio quanto com `lastStand`. Depois, 9/9 passaram. Cada rodada registrou uma entrada e uma falha, com identidade nova ao reencontrar o mesmo chefe na rodada seguinte.

## Integração com a S24 (main)

A S24 (Floresta e Catedral) também usa a chave `wrath`, em **Wrath of the Ancients**. A faixa do Dragão passou a `dragon`: os blocos para a escuta são `dragon-*.mp3`, com os mesmos bytes e hashes da tomada r1. Os `wrath-*.mp3` antigos da S26 são recusados pelo seletor. A S26 usa a infraestrutura compartilhada da S24 (`ThemeMusicEntry`, conferência local e troca de arena); `ThemeTransition` foi removido e os eventos `music_s26_*` foram mantidos. O hash de `S26Blocks` acima é o anterior à renomeação.

## Integração com a S25 (main)

A S25 (Necrópole e Abismo) decidiu que a Torre sem S22 toca **King of the Dead**, já distribuída, para o Rei Esqueleto. Essa regra da `main` substitui a restrição que a revisão F2 havia pedido à S26.
