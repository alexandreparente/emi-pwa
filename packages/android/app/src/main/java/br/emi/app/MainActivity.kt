package br.emi.app

import android.Manifest
import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.Intent
import android.content.pm.ApplicationInfo
import android.content.pm.PackageManager
import android.graphics.Color
import android.net.Uri
import android.os.Bundle
import android.print.PrintAttributes
import android.print.PrintManager
import android.util.Base64
import android.view.WindowInsets
import android.view.WindowInsetsController
import android.webkit.JavascriptInterface
import android.webkit.MimeTypeMap
import android.webkit.ServiceWorkerClient
import android.webkit.ServiceWorkerController
import android.webkit.ValueCallback
import android.webkit.GeolocationPermissions
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import android.widget.Toast
import java.io.ByteArrayInputStream
import java.io.File
import java.io.FileNotFoundException
import java.io.FileOutputStream

/**
 * O aplicativo inteiro: um WebView que abre o site do app (EMIPhoto, EMILayout ou EMIMap, nos assets do sabor) num endereço
 * https próprio (ORIGEM), servido pelos assets, e o liga ao Android onde o navegador do celular falha:
 * - escolher arquivos: o <input type="file"> abre o seletor de arquivos do sistema (ACTION_OPEN_DOCUMENT), depois de pedir
 *   ACCESS_MEDIA_LOCATION; assim as fotos chegam com o GPS e o nome original (o seletor de fotos do sistema os retira);
 * - salvar: os downloads (<a download> com blob:) chegam pela ponte EMINativo e vão para onde o usuário escolher;
 * - imprimir: window.print() abre a impressão do Android (que também salva em PDF).
 * A página recebe a ponte window.EMINativo e o script assets/__nativo.js, posto no início do <head> do app.html.
 * O service worker do app (sw.js) roda como no navegador: os pedidos dele recebem os mesmos arquivos dos assets.
 */
class MainActivity : Activity() {
    companion object {
        const val ORIGEM = "https://app.emi.local"
        private const val PEDIDO_ARQUIVOS = 1
        private const val PEDIDO_SALVAR = 2
        private const val PEDIDO_PERMISSAO = 3
        private const val PEDIDO_GPS = 4
    }

    private lateinit var web: WebView
    private var escolha: ValueCallback<Array<Uri>>? = null     // seletor de arquivos aberto pela página
    private var intencaoEscolha: Intent? = null                 // à espera da resposta da permissão
    private var pedidoGps: Pair<String, GeolocationPermissions.Callback>? = null   // navigator.geolocation à espera da permissão

    /** Arquivo a salvar: os bytes vêm da página em partes, num arquivo temporário, e depois vão ao destino escolhido */
    private class Salvamento(val nome: String, val tipo: String, val temp: File)
    private val salvamentos = mutableMapOf<Int, Salvamento>()
    private val filaSalvar = ArrayDeque<Salvamento>()
    private var salvando: Salvamento? = null
    private var proximoId = 1

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val depuravel = (applicationInfo.flags and ApplicationInfo.FLAG_DEBUGGABLE) != 0
        WebView.setWebContentsDebuggingEnabled(depuravel)
        // Os pedidos do service worker (sw.js: cópia para abrir sem rede e soma dos complementos) não passam pelo
        // WebViewClient: recebem os mesmos arquivos por aqui
        ServiceWorkerController.getInstance().setServiceWorkerClient(object : ServiceWorkerClient() {
            override fun shouldInterceptRequest(req: WebResourceRequest) = servir(req)
        })
        web = WebView(this).apply {
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            settings.setGeolocationEnabled(true)
            settings.allowFileAccess = false
            settings.allowContentAccess = true
            settings.mediaPlaybackRequiresUserGesture = true
            settings.builtInZoomControls = true
            settings.displayZoomControls = false
            settings.useWideViewPort = true
            settings.loadWithOverviewMode = true
            setBackgroundColor(Color.WHITE)
            addJavascriptInterface(Ponte(), "EMINativo")
            webViewClient = Cliente()
            webChromeClient = Navegador()
        }
        val raiz = FrameLayout(this).apply { addView(web) }
        // Android 15 desenha atrás das barras do sistema: a página começa abaixo delas
        raiz.setOnApplyWindowInsetsListener { v, ins ->
            val b = ins.getInsets(WindowInsets.Type.systemBars() or WindowInsets.Type.ime())
            v.setPadding(b.left, b.top, b.right, b.bottom); ins
        }
        setContentView(raiz)
        // Fundo claro atrás das barras do sistema: ícones escuros (hora, bateria), legíveis
        raiz.setBackgroundColor(Color.WHITE)
        val claras = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS or WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS
        window.insetsController?.setSystemBarsAppearance(claras, claras)
        if (savedInstanceState == null || web.restoreState(savedInstanceState) == null) web.loadUrl("$ORIGEM/app.html")
    }

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        web.saveState(outState)
    }

    @Deprecated("Voltar no histórico da página antes de sair")
    override fun onBackPressed() {
        if (web.canGoBack()) web.goBack() else @Suppress("DEPRECATION") super.onBackPressed()
    }

    // ---- Arquivos do app (assets) no endereço ORIGEM ----

    /**
     * Resposta a um pedido ao endereço ORIGEM: o arquivo dos assets (o app.html com a ponte). Outros endereços (mapas,
     * STAC) devolvem null e vão à rede. Serve a página (Cliente) e o service worker (ServiceWorkerController, em onCreate).
     */
    private fun servir(req: WebResourceRequest): WebResourceResponse? {
        val url = req.url
        if (url.scheme != "https" || url.host != Uri.parse(ORIGEM).host) return null
        val caminho = (url.path ?: "/").trimStart('/').ifEmpty { "app.html" }
        return try {
            var dados = assets.open(caminho).use { it.readBytes() }
            if (caminho == "app.html") dados = comPonte(String(dados, Charsets.UTF_8)).toByteArray(Charsets.UTF_8)
            WebResourceResponse(tipo(caminho), if (ehTexto(caminho)) "utf-8" else null, 200, "OK",
                mapOf("Cache-Control" to "no-cache"), ByteArrayInputStream(dados))
        } catch (e: FileNotFoundException) {
            WebResourceResponse("text/plain", "utf-8", 404, "Not Found", emptyMap(), ByteArrayInputStream(ByteArray(0)))
        }
    }

    private inner class Cliente : WebViewClient() {
        override fun shouldInterceptRequest(view: WebView, req: WebResourceRequest) = servir(req)

        /** Links para fora do app abrem no navegador do sistema */
        override fun shouldOverrideUrlLoading(view: WebView, req: WebResourceRequest): Boolean {
            val url = req.url
            if (url.host == Uri.parse(ORIGEM).host) return false
            try { startActivity(Intent(Intent.ACTION_VIEW, url)) } catch (_: ActivityNotFoundException) { }
            return true
        }
    }

    /** O script da ponte (__nativo.js) roda antes de todos os do app: entra logo depois de <head> */
    private fun comPonte(html: String): String {
        val head = Regex("<head[^>]*>", RegexOption.IGNORE_CASE).find(html) ?: return html
        return html.substring(0, head.range.last + 1) + "\n    <script src=\"/__nativo.js\"></script>" + html.substring(head.range.last + 1)
    }

    private fun extensao(caminho: String) = caminho.substringAfterLast('.', "").lowercase()

    private fun tipo(caminho: String): String = when (extensao(caminho)) {
        "html" -> "text/html"
        "js", "mjs" -> "text/javascript"
        "css" -> "text/css"
        "json" -> "application/json"
        "webmanifest" -> "application/manifest+json"
        "svg" -> "image/svg+xml"
        "woff2" -> "font/woff2"
        "woff" -> "font/woff"
        "ttf" -> "font/ttf"
        "wasm" -> "application/wasm"
        else -> MimeTypeMap.getSingleton().getMimeTypeFromExtension(extensao(caminho)) ?: "application/octet-stream"
    }

    private fun ehTexto(caminho: String) =
        extensao(caminho) in setOf("html", "js", "mjs", "css", "json", "webmanifest", "svg", "txt", "md", "xml", "csv", "geojson", "kml")

    // ---- Escolher arquivos (<input type="file">) ----

    private inner class Navegador : WebChromeClient() {
        override fun onShowFileChooser(view: WebView, callback: ValueCallback<Array<Uri>>, params: FileChooserParams): Boolean {
            escolha?.onReceiveValue(null)
            escolha = callback
            val tipos = tiposAceitos(params.acceptTypes)
            val intencao = Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
                addCategory(Intent.CATEGORY_OPENABLE)
                putExtra(Intent.EXTRA_ALLOW_MULTIPLE, params.mode == FileChooserParams.MODE_OPEN_MULTIPLE)
                type = if (tipos.size == 1) tipos[0] else "*/*"
                if (tipos.size > 1) putExtra(Intent.EXTRA_MIME_TYPES, tipos.toTypedArray())
            }
            // Sem a permissão, o Android entrega as fotos com a localização zerada: pede antes de abrir o seletor,
            // só no app que a declara (EMIPhoto) e só quando o seletor é de fotos ou .zip
            if (pedeLocalizacao(tipos) && checkSelfPermission(Manifest.permission.ACCESS_MEDIA_LOCATION) != PackageManager.PERMISSION_GRANTED) {
                intencaoEscolha = intencao
                requestPermissions(arrayOf(Manifest.permission.ACCESS_MEDIA_LOCATION), PEDIDO_PERMISSAO)
            } else abrirSeletor(intencao)
            return true
        }

        /** GPS da página (navigator.geolocation): só no app que declara ACCESS_FINE_LOCATION (EMIMap: src/map/AndroidManifest.xml) */
        override fun onGeolocationPermissionsShowPrompt(origem: String, callback: GeolocationPermissions.Callback) {
            if (!declaraGps) return callback.invoke(origem, false, false)
            if (checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED)
                return callback.invoke(origem, true, false)
            pedidoGps = origem to callback
            requestPermissions(arrayOf(Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION), PEDIDO_GPS)
        }
    }

    /**
     * Tipos do accept do <input> → tipos MIME do seletor. Se algum não tem tipo conhecido (ex.: .geojson, .tif), não
     * filtra: o sistema não conhece o tipo de muitos desses arquivos e os esconderia.
     */
    private fun tiposAceitos(accept: Array<String>): List<String> {
        val tipos = linkedSetOf<String>()
        for (a in accept.flatMap { it.split(',') }.map { it.trim().lowercase() }.filter { it.isNotEmpty() }) {
            when (a) {
                "image/jpeg", "image/jpg", ".jpg", ".jpeg" -> tipos.add("image/jpeg")
                ".zip", "application/zip", "application/x-zip-compressed" -> { tipos.add("application/zip"); tipos.add("application/x-zip-compressed") }
                ".png", "image/png" -> tipos.add("image/png")
                ".svg", "image/svg+xml" -> tipos.add("image/svg+xml")
                ".pdf", "application/pdf" -> tipos.add("application/pdf")
                "image/*" -> tipos.add("image/*")
                else -> return listOf("*/*")
            }
        }
        return if (tipos.isEmpty()) listOf("*/*") else tipos.toList()
    }

    /** O manifesto do sabor declara ACCESS_MEDIA_LOCATION (só o EMIPhoto: src/photo/AndroidManifest.xml) */
    private val declaraLocalizacao by lazy {
        @Suppress("DEPRECATION")
        packageManager.getPackageInfo(packageName, PackageManager.GET_PERMISSIONS).requestedPermissions
            ?.contains(Manifest.permission.ACCESS_MEDIA_LOCATION) == true
    }

    /** O manifesto do sabor declara ACCESS_FINE_LOCATION (só o EMIMap: src/map/AndroidManifest.xml) */
    private val declaraGps by lazy {
        @Suppress("DEPRECATION")
        packageManager.getPackageInfo(packageName, PackageManager.GET_PERMISSIONS).requestedPermissions
            ?.contains(Manifest.permission.ACCESS_FINE_LOCATION) == true
    }

    /** Pedir a permissão de localização das fotos? Só se o app a declara e o seletor aceita fotos JPEG ou .zip */
    private fun pedeLocalizacao(tipos: List<String>) =
        declaraLocalizacao && tipos.any { it == "image/jpeg" || it == "image/*" || it == "application/zip" }

    private fun abrirSeletor(intencao: Intent) {
        try { startActivityForResult(intencao, PEDIDO_ARQUIVOS) }
        catch (e: ActivityNotFoundException) { escolha?.onReceiveValue(null); escolha = null }
    }

    override fun onRequestPermissionsResult(codigo: Int, permissoes: Array<out String>, resultados: IntArray) {
        if (codigo == PEDIDO_GPS) {
            val ok = resultados.any { it == PackageManager.PERMISSION_GRANTED }   // a precisa ou só a aproximada
            pedidoGps?.let { (origem, callback) -> callback.invoke(origem, ok, false) }
            pedidoGps = null
            return
        }
        if (codigo != PEDIDO_PERMISSAO) return super.onRequestPermissionsResult(codigo, permissoes, resultados)
        if (resultados.firstOrNull() != PackageManager.PERMISSION_GRANTED)
            Toast.makeText(this, "Sem o acesso às fotos, o Android entrega as fotos sem a localização (GPS).", Toast.LENGTH_LONG).show()
        intencaoEscolha?.let { abrirSeletor(it) }
        intencaoEscolha = null
    }

    // ---- Salvar arquivos (downloads) ----

    /** Ponte com a página (window.EMINativo). Os métodos rodam fora da linha da tela. */
    private inner class Ponte {
        /** Começa um arquivo a salvar; devolve o número usado em parte() e fim() */
        @JavascriptInterface
        fun inicio(nome: String, tipo: String): Int = synchronized(salvamentos) {
            val id = proximoId++
            val temp = File.createTempFile("salvar", null, cacheDir)
            salvamentos[id] = Salvamento(nome.ifBlank { "arquivo" }, tipo.ifBlank { "application/octet-stream" }, temp)
            id
        }

        /** Mais um pedaço do arquivo, em base64 */
        @JavascriptInterface
        fun parte(id: Int, base64: String) {
            val s = synchronized(salvamentos) { salvamentos[id] } ?: return
            FileOutputStream(s.temp, true).use { it.write(Base64.decode(base64, Base64.DEFAULT)) }
        }

        /** Arquivo completo: pergunta ao usuário onde salvar (um de cada vez) */
        @JavascriptInterface
        fun fim(id: Int) {
            val s = synchronized(salvamentos) { salvamentos.remove(id) } ?: return
            runOnUiThread { filaSalvar.addLast(s); salvarProximo() }
        }

        /**
         * window.print(): impressão do Android (que também salva em PDF), no papel da página (@page size, em mm, lido
         * pelo __nativo.js; 0 = A4) e sem margens, como o app pede para o GeoPDF sair na escala certa
         */
        @JavascriptInterface
        fun imprimir(larguraMm: Double, alturaMm: Double) = runOnUiThread {
            val nome = web.title?.ifBlank { null } ?: getString(R.string.app_name)
            val atributos = PrintAttributes.Builder()
                .setMediaSize(papel(larguraMm, alturaMm))
                .setMinMargins(PrintAttributes.Margins.NO_MARGINS)
                .build()
            (getSystemService(PRINT_SERVICE) as PrintManager).print(nome, web.createPrintDocumentAdapter(nome), atributos)
        }
    }

    /** Papel da impressão: o ISO de mesmo tamanho (A0 a A5), senão um tamanho próprio; deitado se a largura é maior */
    private fun papel(larguraMm: Double, alturaMm: Double): PrintAttributes.MediaSize {
        if (larguraMm <= 0 || alturaMm <= 0) return PrintAttributes.MediaSize.ISO_A4
        val menor = minOf(larguraMm, alturaMm); val maior = maxOf(larguraMm, alturaMm)
        val mils = { mm: Double -> Math.round(mm / 25.4 * 1000).toInt() }
        val iso = listOf(PrintAttributes.MediaSize.ISO_A0, PrintAttributes.MediaSize.ISO_A1, PrintAttributes.MediaSize.ISO_A2,
            PrintAttributes.MediaSize.ISO_A3, PrintAttributes.MediaSize.ISO_A4, PrintAttributes.MediaSize.ISO_A5)
            .firstOrNull { Math.abs(it.widthMils - mils(menor)) <= 20 && Math.abs(it.heightMils - mils(maior)) <= 20 }
        val retrato = iso ?: PrintAttributes.MediaSize("emi_${mils(menor)}x${mils(maior)}",
            "${Math.round(menor)} × ${Math.round(maior)} mm", mils(menor), mils(maior))
        return if (larguraMm > alturaMm) retrato.asLandscape() else retrato
    }

    private fun salvarProximo() {
        if (salvando != null) return
        val s = filaSalvar.removeFirstOrNull() ?: return
        salvando = s
        val intencao = Intent(Intent.ACTION_CREATE_DOCUMENT).apply {
            addCategory(Intent.CATEGORY_OPENABLE)
            type = s.tipo
            putExtra(Intent.EXTRA_TITLE, s.nome)
        }
        try { startActivityForResult(intencao, PEDIDO_SALVAR) }
        catch (e: ActivityNotFoundException) { s.temp.delete(); salvando = null; salvarProximo() }
    }

    @Deprecated("startActivityForResult, sem androidx")
    override fun onActivityResult(codigo: Int, resultado: Int, dados: Intent?) {
        when (codigo) {
            PEDIDO_ARQUIVOS -> {
                val uris = if (resultado != RESULT_OK || dados == null) null else {
                    val clip = dados.clipData
                    if (clip != null) Array(clip.itemCount) { clip.getItemAt(it).uri }
                    else dados.data?.let { arrayOf(it) }
                }
                escolha?.onReceiveValue(uris)
                escolha = null
            }
            PEDIDO_SALVAR -> {
                val s = salvando ?: return
                val destino = dados?.data
                if (resultado == RESULT_OK && destino != null) {
                    try {
                        contentResolver.openOutputStream(destino, "wt")!!.use { saida -> s.temp.inputStream().use { it.copyTo(saida) } }
                        Toast.makeText(this, "Salvo: ${s.nome}", Toast.LENGTH_SHORT).show()
                    } catch (e: Exception) {
                        Toast.makeText(this, "Não foi possível salvar ${s.nome}: ${e.message}", Toast.LENGTH_LONG).show()
                    }
                }
                s.temp.delete()
                salvando = null
                salvarProximo()
            }
            else -> @Suppress("DEPRECATION") super.onActivityResult(codigo, resultado, dados)
        }
    }
}
