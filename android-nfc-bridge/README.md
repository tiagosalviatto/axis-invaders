# Axis NFC Bridge

App Android mínimo que faz o celular se passar por uma tag NFC (Type 4, via HCE) com o link da sala do modo dupla, para o iPhone abrir o convite ao encostar. **Testado e funcionando** (Android → iPhone, dez/2026); veja o resultado no fim deste arquivo.

## O que instalar

- **JDK 17** (ex.: Eclipse Temurin 17). Tem que ser JDK (com `javac`), não JRE.
- **Android SDK** só de linha de comando (sem Android Studio, sem Gradle): `platforms;android-35`, `build-tools;35.0.0` e `platform-tools` (adb).

Se as command-line tools já estão em `%LOCALAPPDATA%\Android\Sdk\cmdline-tools\latest`:

```powershell
$env:JAVA_HOME = 'C:\caminho\do\jdk-17'
$sdk = "$env:LOCALAPPDATA\Android\Sdk"
& "$sdk\cmdline-tools\latest\bin\sdkmanager.bat" --licenses
& "$sdk\cmdline-tools\latest\bin\sdkmanager.bat" "platforms;android-35" "build-tools;35.0.0" "platform-tools"
```

**Neste PC (Tiago) já está instalado** fora do OneDrive: JDK em
`C:\Users\tiago.salviatto\android-spike\jdk-17.0.21.1+2` e SDK em
`C:\Users\tiago.salviatto\android-spike\sdk` (o `adb` fica em `sdk\platform-tools\adb.exe`).
Numa rede corporativa com inspeção de TLS, o `sdkmanager` só baixa com
`$env:SDKMANAGER_OPTS = '-Djavax.net.ssl.trustStoreType=Windows-ROOT'`.

## Como compilar

Dentro de `android-nfc-bridge\`:

```powershell
# Testes do Type4Tag e do UrlRules (só precisa do JDK); cada um imprime "ALL PASSED (N checks)"
.\build.ps1 -Test -Jdk 'C:\caminho\do\jdk-17'

# APK
.\build.ps1 -Jdk 'C:\caminho\do\jdk-17' -Sdk "$env:LOCALAPPDATA\Android\Sdk"
```

- Sem `-Jdk`/`-Sdk`, o script usa `JAVA_HOME` e `ANDROID_SDK_ROOT` (depois `ANDROID_HOME`, depois `%LOCALAPPDATA%\Android\Sdk`).
- Se o Windows bloquear scripts: `powershell -ExecutionPolicy Bypass -File .\build.ps1 -Jdk ... -Sdk ...`
- Saída: `build\axis-nfc-bridge.apk`. A pasta `build\` não vai para o git.
- `build\debug.keystore` é a chave de assinatura. Se apagar a pasta `build\`, desinstale o app antes de instalar de novo (`adb uninstall com.axisinvaders.nfcbridge`), senão o Android recusa a atualização.

## Como instalar no Android

**Opção 0, sem cabo e sem compilar:** no Chrome do Android, abrir
https://tiagosalviatto.github.io/axis-invaders/android-nfc-bridge/apk/axis-nfc-bridge.apk
e instalar (permitir "instalar apps desconhecidos" para o Chrome). É uma cópia de
`build\axis-nfc-bridge.apk` versionada em `apk/`: ao mudar o app, recompile e copie de novo.

**Opção A, cabo USB:** Ajustes → Sobre o telefone → tocar 7 vezes em "Número da versão" → Opções do desenvolvedor → ligar "Depuração USB". Conectar o cabo, aceitar a chave no celular e:

```powershell
& "$env:LOCALAPPDATA\Android\Sdk\platform-tools\adb.exe" install -r build\axis-nfc-bridge.apk
```

**Opção B, sem cabo:** copiar o APK para o celular, abrir pelo gerenciador de arquivos e permitir "instalar apps desconhecidos" para esse app.

## Como abrir com a URL de uma sala

O app só aceita (pelo link ou colando) URLs de sala do jogo. Qualquer página pode abrir `axisnfc://`, então sem essa lista um site qualquer trocaria o link que o Android entrega:

- `https://tiagosalviatto.github.io/axis-invaders/?room=XXXXXX` (o jogo publicado);
- `http://` ou `https://` em `localhost`, `127.0.0.1`, `*.local` ou IP da rede local (`10.x`, `172.16-31.x`, `192.168.x`), qualquer porta, mas só na página do jogo (`/`, `/index.html` ou `/axis-invaders/`). Ex.: `http://192.168.6.117:8123/?room=K7XQ2M`. Outras páginas da rede (como a de administração do roteador) são recusadas.

Nos dois casos, `room` tem que aparecer uma vez só e ter exatamente 6 caracteres de `ABCDEFGHJKMNPQRSTUVWXYZ23456789`. Nome de parâmetro com `%` é recusado (o navegador decodifica `r%6Fom` como `room`, e o iPhone entraria numa sala diferente da que o app mostra). Espaços nas pontas são ignorados; espaço no meio, tab, acento, caractere invisível ou `#` fazem recusar. `HTTPS://` vira `https://`. URL recusada não substitui a atual: o motivo aparece em vermelho na tela.

- **Agora:** abrir o app "Axis NFC", colar a URL no campo e tocar em **Usar esta URL**. Sem nada salvo (ou se o salvo não passar nas regras acima), ele usa `https://tiagosalviatto.github.io/axis-invaders/?room=TEST01`.
- **Pelo jogo** (Chrome no Android): na tela de pareamento, **ENVIAR PELO APP NFC**. O botão
  abre `axisnfc://share?url=<link da sala>`; se o app não estiver instalado, nada acontece
  (de propósito: `intent://` levaria para a Play Store e derrubaria a sala).

- **Testar o link sem o jogo:**

  ```powershell
  adb shell "am start -a android.intent.action.VIEW -d 'axisnfc://share?url=https%3A%2F%2Ftiagosalviatto.github.io%2Faxis-invaders%2F%3Froom%3DK7XQ2M'"
  # Jogo rodando no PC, na rede local:
  adb shell "am start -a android.intent.action.VIEW -d 'axisnfc://share?url=http%3A%2F%2F192.168.6.117%3A8123%2F%3Froom%3DK7XQ2M'"
  ```

  (Na rede local o iPhone precisa estar no mesmo Wi-Fi do PC; `localhost` no iPhone aponta para o próprio iPhone.)

## Checklist do teste

Preparação:

1. **Android:** NFC ligado, app "Axis NFC" aberto, tela ligada e desbloqueada. A linha de status começa com **"Pronto"** (ligar o NFC pelos atalhos rápidos com o app aberto também atualiza a tela). Anote a linha "Aparelho".
2. **iPhone XS ou mais novo:** desbloqueado, tela ligada (a tela inicial serve), fora da Wallet/Apple Pay, câmera fechada, sem modo avião, nenhum app usando NFC.
3. (Opcional) No PC, com o Android no cabo: `adb logcat -s AxisHCE`.

Teste:

4. Encoste o **topo da traseira do iPhone** (onde fica a antena NFC) no **meio da traseira do Android**. Fiquem parados por uns 2 s. Se nada acontecer, deslize devagar alguns centímetros para cima e para baixo, porque a antena do Android muda de lugar conforme o modelo.
5. **Esperado:** aparece no iPhone um banner de NFC com o site (`tiagosalviatto.github.io`, abrir no Safari). Tocar nele abre a URL da sala no Safari.
6. Repita 3 vezes e anote quantas deram certo.

Se o banner não aparecer:

- **(a) Ver se os comandos chegam:** `adb logcat -s AxisHCE`. Uma leitura completa fica assim:

  ```
  <- 00 A4 04 00 07 D2 76 00 00 85 01 01 00     (iPhone seleciona o app NDEF)
  -> 90 00
  <- 00 A4 00 0C 02 E1 03                       (arquivo CC)
  -> 90 00
  <- 00 B0 00 00 0F
  -> 00 0F 20 00 FF 00 FF 04 06 E1 04 04 00 00 FF 90 00
  <- 00 A4 00 0C 02 E1 04                       (arquivo NDEF)
  -> 90 00
  <- 00 B0 00 00 02                             (tamanho)
  <- 00 B0 00 02 ..                             (a mensagem com a URL)
  ```

  - **Nenhuma linha `<-`:** o iPhone nem falou com o app. Ou ele não procura esse tipo de tag em segundo plano, ou o Android não respondeu.
  - **Leitura completa e nada no iPhone:** a tag foi lida e o iOS decidiu não mostrar. É limitação do iOS, não do app.
  - **Termina em `6A 82`, `69 86` ou `6D 00`:** bug no app. Guarde o log.
  - **`69 82`:** o leitor tentou gravar na tag (UPDATE BINARY). É esperado: a tag é só leitura.
- **(b) Ler pelo iPhone de forma explícita:** Ajustes → Central de Controle → adicionar o "Leitor de Tags NFC" (NFC Tag Reader). Abra a Central de Controle, toque no ícone e encoste. Outra opção é Atalhos → Automação → NFC → Escanear. Esse escaneamento só prova que o iPhone detecta o Android, não que lê a URL. E a automação não vai disparar depois, porque o Android usa um ID aleatório a cada toque.
- **(c) Confirmar a tag com outro Android:** instale o **NXP TagInfo** no segundo Android, abra o app e encoste os dois celulares de costas. **Esperado:** ISO 14443-4 / NFC Forum Type 4, com um registro NDEF URI que traz a URL da sala. Se o TagInfo lê e o iPhone não, o problema está do lado do iOS.

## Resultado do teste

**2026-12-10: funcionou.** Com o app aberto no Android (via **ENVIAR PELO APP NFC** no jogo
publicado), o iPhone encostado abriu o convite da sala no Safari e a partida em dupla começou.

Ainda a registrar, para futuros testes: modelo do Android e a linha "Aparelho" do app, modelo
e versão do iOS do iPhone, se o aviso apareceu sozinho ou só pelo leitor da Central de
Controle, e quantos acertos em 3 tentativas.
