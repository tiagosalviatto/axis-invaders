# Axis Invaders

<p align="center">
  <img src="assets/title.gif" width="480" alt="Tela inicial do Axis Invaders">
</p>

<p align="center">
  <b>▶ Jogue agora: <a href="https://tiagosalviatto.github.io/axis-invaders/">tiagosalviatto.github.io/axis-invaders</a></b><br>
  no computador ou no celular
</p>

Um *Space Invaders* de navegador, em pixel art, que
**prepara os jogadores para o dia-a-dia no edifício Eixo**. Cada fase encena uma situação real da rotina do prédio —
e cada chefão é uma lição disfarçada de mini-boss. Defenda o seu posto.

Feito em HTML5 Canvas + JavaScript puro — sem framework, sem build, sem dependências.

## Conceito

A proposta é treinar, brincando, os hábitos do cotidiano no Eixo. As três fases sobem de
dificuldade no estilo clássico (mais fileiras, marcha e tiros mais rápidos a cada nível) e
abrem com uma breve cutscene narrando o contexto:

1. **Cage Rage** — *"Você deixou seu PC desbloqueado!"* O Nicholas Cage quer possuir sua
   máquina. **Lição: trave o computador ao se levantar.**
2. **BYD Velocity** — *"Você veio de carro para o escritório!"* Encare o trânsito.
   **Lição: considere vir de bike ou transporte público.**
3. **Samba Agregado Informal** — *"Happy hour com o time!"* O samba rola até o rapa aparecer.
   **Lição: confraternize (com responsabilidade).**

## Naves

Depois de escolher a nave você informa seu nome (fica lembrado no aparelho). Cada nave muda a
jogabilidade:

| Nave     | Perfil          | Movimento | Cadência de tiro |
|----------|-----------------|-----------|------------------|
| **BS**   | Equilibrada (?) | médio     | média            |
| **PC**   | Agilizada       | rápido    | mais lenta       |
| **ARTY** | Potente         | lento     | muito rápida     |

## Chefões

Cada fase termina num chefe em pixel art com barra de vida e padrão de ataque próprios. O
chefe final tem **duas fases**: ao derrotar a **viatura**, ela chama reforços e se divide em
**dois policiais** — um dá tiros guiados, o outro solta leques — cada um com sua barra de vida.

## Rankings

São dois tipos de ranking global (Supabase), todos com **nome, pontuação, tempo, nave e
dispositivo** (WEB ou MOB):

- **Por fase** — ao concluir cada fase, seu resultado *daquela fase* (pontos e tempo só dela) é
  gravado, e você vê na hora o ranking só daquela fase, com a sua linha destacada.
- **Geral** — quem **zera o jogo** entra no ranking geral com a pontuação total.

A pontuação premia completar as fases e a **velocidade** de cada uma. A tela de **RANKING**
(menu ou game over) tem abas — GERAL, FASE 1, FASE 2, FASE 3 — e fases novas ganham aba sozinhas.
Sem conexão, o jogo cai num placar local automaticamente.

## No celular

O jogo detecta o celular e se adapta:

- **Tela cheia em pé** — o campo de jogo acompanha o formato da tela, até a borda de baixo.
- **Arraste o dedo em qualquer lugar** para mover a nave (ela segue no limite de velocidade
  dela, então cada nave mantém sua personalidade). **O tiro é automático** enquanto o dedo
  está na tela. A nave fica um pouco acima do rodapé para o polegar não cobri-la.
- **Botão II** no canto para pausar; o jogo também pausa sozinho se você sair do app.
- Texto e botões maiores, imagem nítida na resolução real da tela.
- **Instale na tela inicial** (Safari: Compartilhar → *Adicionar à Tela de Início*; Chrome:
  menu → *Instalar app*) para abrir em tela cheia, como um app.
- Vibra ao levar dano (Android; navegadores do iPhone não permitem).

## Jogar em dupla (2 celulares)

Dois jogadores, cada um no seu celular, na mesma partida: mesmos inimigos, mesmo chefe,
pontuação do time.

1. **Quem cria a sala** (o anfitrião, de preferência Android + Chrome): menu →
   **2 JOGADORES** → nome. A tela **MODO DUPLA** mostra o código da sala, um QR code e, no
   Android, o botão **ENVIAR PELO APP NFC**.
2. **Quem entra** (iPhone ou qualquer celular) recebe o convite:
   - **encostando os celulares (NFC)** — ver abaixo; ou
   - **pelo QR code:** aponta a câmera para a tela do anfitrião e toca no link.
3. O convidado toca em **ENTRAR** e informa o nome; os dois escolhem a nave e tocam em
   **PRONTO**. A partida começa nos dois celulares ao mesmo tempo.

### Convite por NFC: encostar o Android no iPhone

Testado e funcionando com Android → iPhone. Uma página web não consegue fazer o Android
"virar" uma etiqueta NFC, então quem faz isso é um app pequeno, o **Axis NFC**
([`android-nfc-bridge/`](android-nfc-bridge/)), instalado uma única vez:

1. No Chrome do Android, abra
   [o APK do Axis NFC](https://tiagosalviatto.github.io/axis-invaders/android-nfc-bridge/apk/axis-nfc-bridge.apk),
   toque em *Baixar mesmo assim* e instale (permita "instalar apps desconhecidos" para o
   Chrome). Deixe o **NFC ligado**.
2. Na tela MODO DUPLA, toque em **ENVIAR PELO APP NFC**: abre o Axis NFC com o link da sala.
3. Com o iPhone desbloqueado, encoste **costas com costas** — o topo da traseira do iPhone no
   meio da traseira do Android — por uns 2 segundos. O iPhone mostra um aviso de NFC; tocar
   nele abre o convite no Safari.
4. No Android, **volte para o Chrome**: a escolha de nave já está esperando.

Se o aviso não aparecer, mexa o iPhone alguns centímetros (a antena muda conforme o modelo do
Android) ou use o QR code. Passo a passo completo, com o que conferir durante a partida:
[`TESTE-DUPLA.md`](TESTE-DUPLA.md).

### Regras e comportamento

- **3 vidas para cada um.** Quem perde as vidas assiste até o fim da fase e volta na
  seguinte com 1 vida; game over quando os dois caem. Pontuação do time.
- Qualquer um pode **pausar** (pausa os dois). Partidas em dupla **não entram no ranking**.
- Se a conexão cair, o jogo congela com um aviso e os dois voltam **pausados** quando a
  conexão volta — inclusive se o Safari recarregar a página (é só tocar em ENTRAR de novo).
- Só 2 jogadores por sala; um terceiro aparelho vê "sala ocupada".

### Como funciona

- O celular de quem criou a sala roda a partida inteira e manda o estado ~10 vezes por
  segundo (grade, chefes, tiros, vidas, placar, explosões); o convidado move a própria nave e
  desenha os próprios tiros na hora, e manda posição e tiros ~10 vezes por segundo.
- A conexão passa pelo **Supabase Realtime** (o mesmo projeto do ranking, sem servidor
  próprio). O QR e o NFC só carregam o link da sala: `…/axis-invaders/?room=CÓDIGO`.
- **Limites do plano gratuito do Supabase** (~100 mensagens/s e ~2 milhões/mês): uma dupla
  jogando manda ~18 mensagens/s (medido). Dependendo de como o Supabase conta (envio, ou
  envio + recebimento), dá entre ~15 e ~30 horas de partida por mês e poucas salas ao mesmo
  tempo. Estourar as cotas pode suspender o projeto, que também guarda o ranking.

**Testar no PC:** sirva o projeto localmente e abra `http://localhost:8000/dev/duo.html`: os
dois "celulares" lado a lado na mesma aba (anfitrião à esquerda; a direita entra sozinha na
sala). Acrescente `?net` à URL do jogo para ver a conexão (latência, mensagens/s).

## Controles

**Teclado (computador)**

| Tecla                 | Ação                                         |
|-----------------------|----------------------------------------------|
| `Space`               | Iniciar · atirar · confirmar · sair do Game Over |
| `←` `→` / `A` `D`     | Mover · escolher nave · trocar aba do ranking |
| `↑` `↓` / `W` `S`     | Mover (faixa inferior da tela)               |
| `Enter`               | Confirmar nave / nome                        |
| `R`                   | Ver ranking (menu / game over)               |
| `2`                   | Jogar em dupla (menu)                        |
| `Esc`                 | Voltar                                       |
| `P`                   | Pausar                                       |
| qualquer tecla        | Avançar as cutscenes                         |

Os botões da tela também funcionam com o mouse.

**Toque (celular)**: toque nos botões; arraste em qualquer lugar para mover (tiro automático);
toque para avançar as cutscenes; **II** para pausar.

## Como rodar

- **Online:** o link do GitHub Pages acima (HTTPS — ranking global e instalação funcionam).
- **Local:** sirva por HTTP — por exemplo `python -m http.server` — e acesse
  `http://localhost:8000`. Abrir o `index.html` direto (`file://`) funciona, mas só com o
  placar local (o Supabase bloqueia por CORS).
- **Testar o layout de celular no computador:** acrescente `?portrait` à URL.

As credenciais públicas do Supabase ficam em `src/config.js` (a *anon key* é segura de
versionar; o acesso é protegido por Row Level Security). Tabelas: `scores` (ranking geral) e
`stage_scores` (ranking por fase, filtrado pela coluna `stage`).

**Publicando uma versão nova:** a cada mudança em CSS/JS, atualize o `?v=` de **todos** os
arquivos no `index.html`. O GitHub Pages deixa o navegador guardar cada arquivo por 10 minutos;
sem isso, celulares podem misturar arquivos velhos e novos.

## Tech

- HTML5 Canvas + JavaScript puro (sem frameworks, build ou dependências).
- Sprites de inimigos/projéteis gerados por código a partir de uma mini-DSL de grade em texto;
  arte dos chefes em PNG (gerada no PixeLab) com *fallback* procedural.
- SFX sintetizados via WebAudio (nenhum arquivo de áudio embarcado).
- Input por **ações** (teclado, mouse e toque alimentam a mesma camada) via Pointer Events;
  botões desenhados no próprio canvas.
- No celular, canvas em retrato com a resolução real da tela (até 2×); *web app manifest*
  para instalar na tela inicial.
- Rankings via Supabase (REST/PostgREST por `fetch`), com cache local (`localStorage`) de
  fallback.
- Tudo num único namespace `window.AxisInvaders`, carregado por `<script>` em ordem.
- Modo dupla: `net.js` (cliente mínimo do Supabase Realtime, protocolo Phoenix sobre
  WebSocket), `coop.js` (sala, pareamento, telas sincronizadas), `coopSync.js` (snapshots do
  anfitrião e nave local do convidado), `qr.js` + `vendor/qrcode.js` (qrcode-generator, MIT).
- App **Axis NFC** (`android-nfc-bridge/`): Java puro, sem Gradle; emula uma etiqueta NFC
  Forum Type 4 por *Host Card Emulation* com o link da sala. Compilação, testes e instalação
  no [README do app](android-nfc-bridge/README.md).
