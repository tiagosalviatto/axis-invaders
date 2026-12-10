# Modo dupla: guia de teste nos celulares

**Para que serve:** jogar com o Android (quem cria a sala) e o iPhone (quem entra) na mesma
partida, convidando por QR code, por adesivo NFC ou encostando um celular no outro.

Tudo pelo site publicado: **https://tiagosalviatto.github.io/axis-invaders/**
(acrescente `?net` ao endereço para ver no topo a conexão: `joined`, latência, mensagens/s).

---

## 1. Conectar pelo NFC de dentro do jogo (encostar o Android no iPhone)

### Uma vez só: instalar o app "Axis NFC" no Android

O jogo é uma página web, e uma página não consegue fazer o Android "virar" uma etiqueta NFC.
Quem faz isso é um app pequeno, instalado uma única vez:

1. No **Chrome do Android**, abra:
   **https://tiagosalviatto.github.io/axis-invaders/android-nfc-bridge/apk/axis-nfc-bridge.apk**
2. O Chrome avisa que o arquivo pode ser perigoso: toque em **Baixar mesmo assim**.
3. Abra o download. Se o Android pedir, permita **"Instalar apps desconhecidos"** para o Chrome
   e toque em **Instalar**. (O Play Protect pode avisar que o app é desconhecido: toque em
   *Instalar mesmo assim*. É um app de teste, sem loja.)
4. Confirme que o **NFC está ligado** (Configurações → Dispositivos conectados → NFC).

### A cada partida

| # | No Android (anfitrião) | No iPhone (convidado) | O que deve acontecer |
|---|---|---|---|
| 1 | Chrome → site do jogo → **2 JOGADORES** → nome → **COMEÇAR** | | Tela **MODO DUPLA** com código da sala, QR e "aguardando o jogador 2…" |
| 2 | Tocar **ENVIAR PELO APP NFC** | | Abre o app **Axis NFC** com o link da sala e o status **"Pronto"** (na 1ª vez o Android pode perguntar com que app abrir: escolha Axis NFC) |
| 3 | Deixar o app aberto, tela ligada | Desbloquear, ficar na tela inicial (fora da Câmera e da Wallet) | |
| 4 | Encostar **as costas** dos dois celulares: o **topo da traseira do iPhone** no **meio da traseira do Android**, parados por ~2 s | | No iPhone aparece um **aviso de NFC** com o site do jogo |
| 5 | | Tocar no aviso | Safari abre **CONVITE · SALA XXXXXX** |
| 6 | **Voltar para o Chrome** (botão voltar ou apps recentes) | **ENTRAR** → nome → **COMEÇAR** | Os dois vão para a escolha de nave |
| 7 | Escolher a nave → **PRONTO** | Escolher a nave → **PRONTO** | A partida começa nos dois |

**Se o aviso não aparecer no iPhone (passo 4):**
- Mexa o iPhone devagar alguns centímetros para cima e para baixo: a antena do Android muda de
  lugar conforme o modelo.
- Tente pelo leitor explícito: Ajustes → Central de Controle → adicionar **Leitor de Tags NFC**;
  abra a Central de Controle, toque no ícone e encoste de novo.
- O QR da tela MODO DUPLA continua valendo como plano B (Câmera do iPhone → tocar no link).

**Anote o resultado** (é a pergunta que este teste responde):
funciona sozinho / só pelo leitor da Central de Controle / não funciona. Diga também o modelo dos
dois celulares e a versão do iOS.

---

## 2. Convite por QR (o caminho que sempre funciona)

1. Android: site do jogo → **2 JOGADORES** → nome → tela MODO DUPLA.
2. iPhone: **Câmera** apontada para o QR → tocar no link → **ENTRAR** → nome.
3. Os dois escolhem a nave e tocam **PRONTO**.

## 3. Convite por adesivo NFC (sem app, precisa de um adesivo NTAG213/215)

1. Android, na tela MODO DUPLA: tocar **GRAVAR TAG NFC** e encostar o adesivo atrás do celular.
   **Esperado:** "tag gravada ✓" (na 1ª vez o Chrome pede permissão de NFC).
2. iPhone desbloqueado encosta no adesivo → aviso → Safari abre o convite.

---

## 4. O que conferir durante a partida

| # | Ação | Resultado esperado |
|---|---|---|
| 1 | Jogar ~30 s atirando | Inimigo morto some nas duas telas; **SCORE igual**; nave do parceiro com o nome embaixo; vidas do parceiro sob a barra do topo |
| 2 | Pausar no iPhone (botão **II**) | Os dois pausam; **CONTINUAR** em qualquer um retoma os dois |
| 3 | iPhone: ir para outro app ~10 s e voltar | Android mostra **CONEXÃO PERDIDA**; ao voltar, o aviso some e os dois estão pausados |
| 4 | Recarregar a página no iPhone e tocar ENTRAR de novo | Volta para a mesma partida (pode levar até ~5 s) |
| 5 | Um dos dois perder as 3 vidas | Ele some com "você caiu · volta na próxima fase"; o outro continua |
| 6 | Os dois perderem (ou zerar a fase) | Mesma tela nos dois (GAME OVER ou FASE CONCLUÍDA); nada vai para o ranking |

## O que NÃO está incluído

- Partidas em dupla não entram no ranking.
- Se o parceiro sair de vez, a partida não continua sozinha: é preciso voltar ao menu.
- Só 2 jogadores por sala; conexão sempre via Supabase (não é ponto-a-ponto).
- O app NFC é um protótipo: instalado por APK, sem loja, sem ícone.

Se algo falhar, diga **a seção e o número do passo** e o que apareceu na tela.
