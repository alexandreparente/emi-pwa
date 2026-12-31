# App Android (EMIPhoto, EMILayout e EMIMap)

Um app nativo simples para cada aplicativo: um WebView que abre o **mesmo site** publicado no GitHub Pages
(`dist/site/emi<app>`, montado por `scripts/montar.mjs --site`), guardado dentro do APK. O código do app não muda;
este projeto só liga ao Android o que o navegador do celular não faz bem.

## Por que um app nativo

No Chrome do Android, as fotos escolhidas chegam ao site **sem a localização (GPS zerado) e com o nome trocado por um
número**: o seletor de fotos do sistema retira esses dados. No app nativo, o seletor de arquivos do sistema
(`ACTION_OPEN_DOCUMENT`), com a permissão de localização das fotos (`ACCESS_MEDIA_LOCATION`), entrega as fotos inteiras.

## Como funciona

| Peça | O que faz |
|---|---|
| `app/build.gradle.kts` | Um projeto, três sabores: `photo` (`br.emi.emiphoto`, EMIPhoto), `layout` (`br.emi.emilayout`, EMILayout) e `map` (`br.emi.emimap`, EMIMap). Cada sabor leva o seu site e o seu ícone (`packages/<app>/assets/icons/icon512.png`). |
| `MainActivity.kt` | Serve os arquivos do APK em `https://app.emi.local` (para a página e para o service worker), abre o seletor de arquivos do sistema, salva downloads onde o usuário escolher e imprime (a impressão do Android também salva em PDF). |
| `assets/__nativo.js` | Posto no início do `<head>` do `app.html`: manda os downloads (`<a download>`) e o `window.print()` ao Android pela ponte `window.EMINativo`. |
| `src/photo/AndroidManifest.xml` | Só o EMIPhoto pede `ACCESS_MEDIA_LOCATION`, e só quando o seletor é de fotos ou `.zip`. Nenhum pede `READ_MEDIA_IMAGES`. |
| `src/map/AndroidManifest.xml` | Só o EMIMap pede a localização (`ACCESS_FINE_LOCATION` e `ACCESS_COARSE_LOCATION`), na primeira vez que a página usa o GPS (`navigator.geolocation`). |

No código do app, só `packages/photo/js/fotos/android.js` sabe do APK (`'EMINativo' in window`): dentro dele, o card 1
volta a aceitar fotos (não só `.zip`) e não mostra o aviso do Android. A spec `106-app-android` garante que a ponte não
aparece em outro arquivo.

O service worker (`sw.js`) roda como no navegador: os complementos (Configurações > Geral) e a cópia para abrir sem
internet funcionam. Os dados guardados (itens do usuário, complementos) ficam no app, separados dos do Chrome.

## Ferramentas

- JDK 17 ou mais novo (`JAVA_HOME`; padrão `~/opt/jdk-21`);
- SDK do Android com a plataforma `android-35` e as build-tools 35 (`ANDROID_HOME`; padrão `~/Android/Sdk`);
- Gradle 8.10 ou mais novo (`GRADLE`; padrão `~/opt/gradle-8.10.2/bin/gradle`, senão o `gradle` do PATH).

Na primeira montagem, o Gradle baixa o plugin do Android e o do Kotlin (ficam em `~/.gradle`). O app não usa outras
bibliotecas.

## Montar

```bash
npm run apk            # APK de teste dos três: dist/apk/emi<app>-<versão>-debug.apk
npm run apk:photo      # só o EMIPhoto (ou apk:layout, apk:map)
npm run montar-apk-dev # versão em desenvolvimento dos três: dist/apk/emi<app>-0.8-dev-debug.apk
npm run montar-apk-dev -- photo   # só o EMIPhoto (ou layout, map)
```

O APK de desenvolvimento leva o site de `montar.mjs --dev` e instala ao lado do comum, sem substituí-lo: tem identificador
próprio (`br.emi.emi<app>.dev`), "(dev)" no nome e dados separados. Como o `servir-dev`, refaz `dist/site`.

A versão (`versionName`) é a do `manifest.webmanifest` do app; o `versionCode` é maior·10000 + menor·100 + correção
(0.3.0 → 300). Para instalar num aparelho com a depuração USB ligada: `adb install -r dist/apk/emiphoto-0.3.0-debug.apk`.
O APK de teste também pode ser copiado para o celular e aberto (é preciso permitir a instalação de apps desconhecidos).

## Publicar na Play Store

A Play Store recebe um pacote `.aab` assinado com a **chave de publicação**, que não fica no repositório. Crie-a uma vez
e guarde-a (com as senhas) em lugar seguro: sem ela não se publica atualização.

```bash
mkdir -p ~/.emi-android
keytool -genkeypair -v -keystore ~/.emi-android/emi.jks -alias emi -keyalg RSA -keysize 4096 -validity 10000
```

Depois, crie `~/.emi-android/assinatura.properties`:

```properties
keystore=/home/<usuário>/.emi-android/emi.jks
keystoreSenha=...
alias=emi
aliasSenha=...
```

ou defina as variáveis `EMI_KEYSTORE`, `EMI_KEYSTORE_SENHA`, `EMI_KEY_ALIAS` e `EMI_KEY_SENHA`. Então:

```bash
npm run aab:photo      # dist/apk/emiphoto-<versão>.aab (ou aab:layout)
```

A conta de desenvolvedor do Google Play tem taxa única de US$ 25. Contas pessoais novas precisam de um teste fechado
com 12 testadores por 14 dias antes da publicação.
