import java.util.Properties

/*
 * Um projeto, três aplicativos (sabores): photo (EMIPhoto), layout (EMILayout) e map (EMIMap). O código nativo é o mesmo; cada sabor
 * leva o seu site, montado em dist/site/emi<app> por scripts/montar.mjs --site, e o seu ícone (assets/icons/icon512.png
 * do pacote do app). Versão: -Pversao=0.3.0 (a do manifest.webmanifest, que o scripts/montar-apk.mjs lê) e
 * -PversaoCodigo=300 (maior·10000 + menor·100 + correção). Com -Pdev (montar-apk.mjs --dev), o site é o de desenvolvimento
 * (dist/site/dev), e o identificador (.dev) e o nome "(dev)" próprios deixam instalar os dois lado a lado, com dados separados.
 * Assinatura do release (.aab da Play Store): variáveis EMI_KEYSTORE, EMI_KEYSTORE_SENHA, EMI_KEY_ALIAS e EMI_KEY_SENHA,
 * ou o arquivo ~/.emi-android/assinatura.properties (keystore, keystoreSenha, alias, aliasSenha). Nada disso fica no repositório.
 */
plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

val pacotes = rootDir.resolve("..")                    // packages/
val dev = hasProperty("dev")                           // versão em desenvolvimento
val dist = rootDir.resolve(if (dev) "../../dist/site/dev" else "../../dist/site")   // site montado
val sabores = mapOf("photo" to "EMIPhoto", "layout" to "EMILayout", "map" to "EMIMap")

/** Assinatura do release: variáveis de ambiente ou arquivo fora do repositório; null se não houver */
fun assinatura(): Map<String, String>? {
    val env = System.getenv()
    if (env["EMI_KEYSTORE"] != null) return mapOf(
        "keystore" to env["EMI_KEYSTORE"]!!, "keystoreSenha" to (env["EMI_KEYSTORE_SENHA"] ?: ""),
        "alias" to (env["EMI_KEY_ALIAS"] ?: ""), "aliasSenha" to (env["EMI_KEY_SENHA"] ?: env["EMI_KEYSTORE_SENHA"] ?: ""))
    val arq = File(System.getProperty("user.home"), ".emi-android/assinatura.properties")
    if (!arq.exists()) return null
    val p = Properties().apply { arq.inputStream().use { load(it) } }
    return p.stringPropertyNames().associateWith { p.getProperty(it) }
}

android {
    namespace = "br.emi.app"
    compileSdk = 35
    defaultConfig {
        minSdk = 29                                    // Android 10: ACCESS_MEDIA_LOCATION
        targetSdk = 35
        versionName = (findProperty("versao") as String?) ?: "0.0.0"
        versionCode = ((findProperty("versaoCodigo") as String?) ?: "1").toInt()
    }
    signingConfigs {
        assinatura()?.let { a ->
            create("release") {
                storeFile = file(a["keystore"]!!); storePassword = a["keystoreSenha"]
                keyAlias = a["alias"]; keyPassword = a["aliasSenha"]
            }
        }
    }
    buildTypes {
        release {
            isMinifyEnabled = false
            signingConfigs.findByName("release")?.let { signingConfig = it }
        }
    }
    flavorDimensions += "app"
    productFlavors {
        sabores.forEach { (app, nome) ->
            create(app) {
                dimension = "app"
                applicationId = "br.emi.emi$app" + if (dev) ".dev" else ""
                resValue("string", "app_name", if (dev) "$nome (dev)" else nome)
            }
        }
    }
    sourceSets {
        sabores.keys.forEach { app ->
            getByName(app) {
                assets.srcDir(dist.resolve("emi$app"))
            }
        }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
}

/**
 * Ícone do sabor: o icon512.png do app, copiado para um drawable gerado (ic_app). Confere antes se o site foi montado.
 */
abstract class IconeDoApp : DefaultTask() {
    @get:InputFile abstract val icone: RegularFileProperty
    @get:Input abstract val site: Property<String>
    @get:OutputDirectory abstract val saida: DirectoryProperty

    @TaskAction
    fun copiar() {
        if (!File(site.get(), "app.html").exists())
            throw GradleException("Falta o site em ${site.get()}: rode node scripts/montar.mjs --site (ou npm run apk).")
        val dir = saida.get().asFile.resolve("drawable-nodpi")
        dir.mkdirs()
        icone.get().asFile.copyTo(dir.resolve("ic_app.png"), overwrite = true)
    }
}

androidComponents {
    onVariants { variante ->
        val app = variante.flavorName ?: return@onVariants
        val tarefa = tasks.register<IconeDoApp>("icone${variante.name.replaceFirstChar { it.uppercase() }}") {
            icone.set(pacotes.resolve("$app/assets/icons/icon512.png"))
            site.set(dist.resolve("emi$app").path)
        }
        variante.sources.res?.addGeneratedSourceDirectory(tarefa, IconeDoApp::saida)
    }
}
