#!/usr/bin/env node
/* Monta os aplicativos Android (packages/android): o site do app (montar.mjs --site) dentro de um app nativo.
 *
 *   node scripts/montar-apk.mjs                 APK de teste (debug) dos três apps
 *   node scripts/montar-apk.mjs photo           só o EMIPhoto (ou layout, map)
 *   node scripts/montar-apk.mjs photo --release pacote da Play Store (.aab), assinado com a chave de publicação
 *
 * Saída: dist/apk/emi<app>-<versão>-debug.apk ou dist/apk/emi<app>-<versão>.aab. A versão é a do manifest.webmanifest
 * do app; o versionCode é maior·10000 + menor·100 + correção (0.3.0 → 300), que só cresce.
 * Ferramentas (packages/android/README.md): JDK 17+ (JAVA_HOME, padrão ~/opt/jdk-21), SDK do Android (ANDROID_HOME,
 * padrão ~/Android/Sdk) e Gradle 8.10+ (GRADLE, padrão ~/opt/gradle-8.10.2/bin/gradle, senão o gradle do PATH).
 * O release pede a chave: EMI_KEYSTORE, EMI_KEYSTORE_SENHA, EMI_KEY_ALIAS, EMI_KEY_SENHA ou ~/.emi-android/assinatura.properties.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ANDROID = path.join(RAIZ, 'packages', 'android');
const SAIDA = path.join(RAIZ, 'dist', 'apk');
const APPS = ['photo', 'layout', 'map'];                  // os sabores de packages/android/app/build.gradle.kts
const CASA = os.homedir();

const args = process.argv.slice(2);
const release = args.includes('--release');
const apps = args.filter(a => !a.startsWith('--'));
for (const a of apps) if (!APPS.includes(a)) falhar(`app desconhecido: ${a} (opções: ${APPS.join(', ')})`);
const escolhidos = apps.length ? apps : APPS;

function falhar(msg) { console.error(msg); process.exit(1); }

/** Versão do app (manifest.webmanifest) e o número que a Play Store exige crescente */
function versao(app) {
    const v = JSON.parse(fs.readFileSync(path.join(RAIZ, 'packages', app, 'manifest.webmanifest'), 'utf8')).version;
    const m = /^(\d+)\.(\d+)\.(\d+)$/.exec(v || '');
    if (!m || +m[2] > 99 || +m[3] > 99) falhar(`${app}: versão "${v}" do manifest.webmanifest fora do formato maior.menor.correção (menor e correção até 99)`);
    return { nome: v, codigo: +m[1] * 10000 + +m[2] * 100 + +m[3] };
}

/** Primeiro caminho que existe, ou o último (para a mensagem de erro) */
const primeiro = (...c) => c.filter(Boolean).find(p => fs.existsSync(p));

/** Versão principal do Java em `jdk` (8 para 1.8.0_431, 21 para 21.0.13), ou 0 se não roda */
function versaoJava(jdk) {
    const r = spawnSync(path.join(jdk, 'bin', 'java'), ['-version'], { encoding: 'utf8' });
    const m = /version "(\d+)(?:\.(\d+))?/.exec((r.stderr || '') + (r.stdout || ''));
    return !m ? 0 : m[1] === '1' ? +m[2] : +m[1];
}

function ambiente() {
    const env = { ...process.env };
    // o plugin do Android pede JDK 17+: um JAVA_HOME mais antigo (ex.: Java 8 no .bashrc) cede a vez ao ~/opt/jdk-21
    const jdks = [process.env.JAVA_HOME, path.join(CASA, 'opt', 'jdk-21')].filter(j => j && fs.existsSync(j));
    env.JAVA_HOME = jdks.find(j => versaoJava(j) >= 17);
    if (env.JAVA_HOME && process.env.JAVA_HOME && env.JAVA_HOME !== process.env.JAVA_HOME)
        console.log(`JAVA_HOME ${process.env.JAVA_HOME} é anterior ao Java 17; usando ${env.JAVA_HOME}`);
    env.ANDROID_HOME = primeiro(process.env.ANDROID_HOME, process.env.ANDROID_SDK_ROOT, path.join(CASA, 'Android', 'Sdk'));
    if (!env.JAVA_HOME) falhar('JDK 17 ou mais novo não encontrado: defina JAVA_HOME (veja packages/android/README.md).');
    if (!env.ANDROID_HOME) falhar('SDK do Android não encontrado: defina ANDROID_HOME (veja packages/android/README.md).');
    return env;
}

function gradle() {
    const g = primeiro(process.env.GRADLE, path.join(CASA, 'opt', 'gradle-8.10.2', 'bin', 'gradle'));
    return g || 'gradle';
}

function rodar(cmd, argumentos, opcoes) {
    const r = spawnSync(cmd, argumentos, { stdio: 'inherit', ...opcoes });
    if (r.error) falhar(`não foi possível rodar ${cmd}: ${r.error.message}`);
    if (r.status !== 0) process.exit(r.status || 1);
}

const nomeSabor = (app) => app[0].toUpperCase() + app.slice(1);

// 0. o release precisa da chave de publicação (sem ela, o .aab sairia sem assinatura)
if (release && !process.env.EMI_KEYSTORE && !fs.existsSync(path.join(CASA, '.emi-android', 'assinatura.properties')))
    falhar('Sem a chave de publicação: defina EMI_KEYSTORE (e as senhas) ou crie ~/.emi-android/assinatura.properties (veja packages/android/README.md).');

// 1. o site de cada app, sem testes nem documentação
rodar(process.execPath, [path.join(RAIZ, 'scripts', 'montar.mjs'), ...escolhidos, '--site']);

// 2. o app nativo de cada um
const env = ambiente();
fs.mkdirSync(SAIDA, { recursive: true });
for (const app of escolhidos) {
    const v = versao(app), sabor = nomeSabor(app);
    const tarefa = release ? `:app:bundle${sabor}Release` : `:app:assemble${sabor}Debug`;
    console.log(`\n${app}: ${tarefa} (versão ${v.nome}, código ${v.codigo})`);
    rodar(gradle(), ['--console=plain', '-q', tarefa, `-Pversao=${v.nome}`, `-PversaoCodigo=${v.codigo}`], { cwd: ANDROID, env });
    const gerado = release
        ? path.join(ANDROID, 'app', 'build', 'outputs', 'bundle', `${app}Release`, `app-${app}-release.aab`)
        : path.join(ANDROID, 'app', 'build', 'outputs', 'apk', app, 'debug', `app-${app}-debug.apk`);
    if (!fs.existsSync(gerado)) falhar(`${app}: o Gradle não gerou ${path.relative(RAIZ, gerado)}`);
    const destino = path.join(SAIDA, `emi${app}-${v.nome}${release ? '.aab' : '-debug.apk'}`);
    fs.copyFileSync(gerado, destino);
    console.log(`${app}: ${path.relative(RAIZ, destino)}`);
}
