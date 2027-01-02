package jp.yonekou.asobibako

import android.annotation.SuppressLint
import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.content.res.Configuration
import android.graphics.Bitmap
import android.graphics.Color
import android.graphics.Rect
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.view.PixelCopy
import android.view.View
import android.view.ViewGroup
import android.view.WindowInsets
import android.view.WindowInsetsController
import android.view.WindowManager
import android.webkit.JavascriptInterface
import android.webkit.RenderProcessGoneDetail
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient

class MainActivity : Activity() {
    private lateinit var bars: BarsLayout
    private lateinit var web: WebView
    private lateinit var files: WebFiles
    private var pickFile: ValueCallback<Array<Uri>>? = null
    private var fullscreen = false
    private var lightTop = false
    private var lightBottom = false

    override fun attachBaseContext(base: Context) = super.attachBaseContext(ThemeStore.wrap(base))

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        files = WebFiles(assets)
        edgeToEdge()
        val green = getColor(R.color.splash)
        bars = BarsLayout(this).apply { setColors(green, green) }
        web = WebView(this).apply {
            setBackgroundColor(green)   // Web の最初の絵が出るまで、起動画面と同じ色
            overScrollMode = View.OVER_SCROLL_NEVER
            isVerticalScrollBarEnabled = false
            isHorizontalScrollBarEnabled = false
        }
        setUp(web)
        bars.addView(web, ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT)
        setContentView(bars)
        applyBars()
        web.loadUrl(WebFiles.START_URL)
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun setUp(view: WebView) {
        view.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true                    // 設定・途中の対局・成績(localStorage)
            mediaPlaybackRequiresUserGesture = false    // BGM を、触る前から鳴らせるように
            useWideViewPort = true
            textZoom = 100                              // 端末の文字の大きさで、盤の並びが崩れないように
            setSupportZoom(false)
            allowFileAccess = false
            allowContentAccess = true                   // アイコンの写真を選ぶ時に使う
            cacheMode = WebSettings.LOAD_DEFAULT
        }
        view.addJavascriptInterface(Bridge(), "AsobiApp")
        view.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? =
                files.open(request)

            // あそび箱の外のページ(ライセンスの元のページなど)は、ブラウザで開く
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                if (!request.isForMainFrame || WebFiles.isHome(request.url)) return false
                openBrowser(request.url)
                return true
            }

            // 端末のメモリ不足などで画面の部分だけが落ちた時は、開き直す(途中の対局は保存してある)
            override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean {
                bars.removeView(view)
                view.destroy()
                recreate()
                return true
            }
        }
        view.webChromeClient = object : WebChromeClient() {
            override fun onShowFileChooser(
                view: WebView, callback: ValueCallback<Array<Uri>>, params: FileChooserParams,
            ): Boolean {
                pickFile?.onReceiveValue(null)
                pickFile = callback
                return try {
                    @Suppress("DEPRECATION")
                    startActivityForResult(params.createIntent(), PICK_FILE)
                    true
                } catch (e: ActivityNotFoundException) {
                    pickFile = null
                    false
                }
            }
        }
    }

    private fun openBrowser(url: Uri) {
        if (url.scheme != "https" && url.scheme != "http") return
        try {
            startActivity(Intent(Intent.ACTION_VIEW, url).addCategory(Intent.CATEGORY_BROWSABLE))
        } catch (e: ActivityNotFoundException) {
            // ブラウザが無い端末では何もしない
        }
    }

    @Deprecated("Deprecated in Java")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        if (requestCode != PICK_FILE) {
            @Suppress("DEPRECATION")
            super.onActivityResult(requestCode, resultCode, data)
            return
        }
        pickFile?.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(resultCode, data))
        pickFile = null
    }

    // 戻る: ゲームの中の「戻る」と同じ(js/app.js が履歴で受ける)。メニューまで戻っていれば、アプリを後ろに回す
    @Deprecated("Deprecated in Java")
    override fun onBackPressed() {
        if (web.canGoBack()) web.goBack() else moveTaskToBack(true)
    }

    override fun onResume() {
        super.onResume()
        web.onResume()
    }

    override fun onPause() {
        web.onPause()
        super.onPause()
    }

    override fun onDestroy() {
        pickFile?.onReceiveValue(null)
        pickFile = null
        if (web.parent != null) {
            bars.removeView(web)
            web.destroy()
        }
        super.onDestroy()
    }

    override fun onConfigurationChanged(newConfig: Configuration) {
        super.onConfigurationChanged(newConfig)
        web.evaluateJavascript("window.__asobiSystemTheme&&__asobiSystemTheme()", null)
    }

    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (hasFocus) applyBars()
    }

    // ---- 時刻・戻るの帯

    private fun edgeToEdge() {
        window.addFlags(WindowManager.LayoutParams.FLAG_DRAWS_SYSTEM_BAR_BACKGROUNDS)
        @Suppress("DEPRECATION")
        window.statusBarColor = Color.TRANSPARENT
        @Suppress("DEPRECATION")
        window.navigationBarColor = Color.TRANSPARENT
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            window.isNavigationBarContrastEnforced = false
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            window.setDecorFitsSystemWindows(false)
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            window.attributes = window.attributes.apply {
                layoutInDisplayCutoutMode = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                    WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS
                } else {
                    WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES
                }
            }
        }
    }

    /** 画面のいちばん上・いちばん下の 2 列の色を見て、帯を同じ色にする。明るい色の時は、時刻などの字を黒くする */
    private fun matchBars() {
        if (!web.isAttachedToWindow || web.width < 1 || web.height < EDGE) return
        edgeColor(web.top) { top ->
            edgeColor(web.bottom - EDGE) { bottom ->
                lightTop = Color.luminance(top) > 0.4f
                lightBottom = Color.luminance(bottom) > 0.4f
                bars.setColors(top, bottom)
                web.setBackgroundColor(bottom)
                applyBars()
            }
        }
    }

    private fun edgeColor(y: Int, result: (Int) -> Unit) {
        val at = IntArray(2).also { bars.getLocationInWindow(it) }
        val row = Rect(at[0] + web.left, at[1] + y, at[0] + web.right, at[1] + y + EDGE)
        val small = Bitmap.createBitmap(32, 1, Bitmap.Config.ARGB_8888)
        try {
            PixelCopy.request(window, row, small, { code ->
                if (code == PixelCopy.SUCCESS && !isDestroyed) {
                    val p = IntArray(small.width).also { small.getPixels(it, 0, small.width, 0, 0, small.width, 1) }
                    result(Color.rgb(p.sumOf(Color::red) / p.size, p.sumOf(Color::green) / p.size, p.sumOf(Color::blue) / p.size))
                }
                small.recycle()
            }, Handler(Looper.getMainLooper()))
        } catch (e: IllegalArgumentException) {
            small.recycle()   // 画面がまだ出ていない・もう閉じた
        }
    }

    private fun applyBars() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            val c = window.decorView.windowInsetsController ?: return
            val status = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS
            val navigation = WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS
            c.setSystemBarsAppearance(
                (if (lightTop) status else 0) or (if (lightBottom) navigation else 0), status or navigation,
            )
            c.systemBarsBehavior = WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
            if (fullscreen) c.hide(WindowInsets.Type.systemBars()) else c.show(WindowInsets.Type.systemBars())
            return
        }
        @Suppress("DEPRECATION")
        window.decorView.systemUiVisibility = View.SYSTEM_UI_FLAG_LAYOUT_STABLE or
            View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN or
            View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION or
            (if (lightTop) View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR else 0) or
            (if (lightBottom) View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR else 0) or
            (if (fullscreen) {
                View.SYSTEM_UI_FLAG_FULLSCREEN or View.SYSTEM_UI_FLAG_HIDE_NAVIGATION or
                    View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
            } else {
                0
            })
    }

    /** src/web/android.js から呼ぶ物。画面を触る所は、画面の係(UI スレッド)に回す */
    private inner class Bridge {
        @JavascriptInterface
        fun setTheme(theme: String) = runOnUiThread { ThemeStore.set(this@MainActivity, theme) }

        @JavascriptInterface
        fun systemDark(): Boolean = ThemeStore.isDark(applicationContext.resources.configuration)

        @JavascriptInterface
        fun setFullscreen(on: Boolean) = runOnUiThread {
            fullscreen = on
            applyBars()
        }

        @JavascriptInterface
        fun screenChanged() = runOnUiThread { matchBars() }

        @JavascriptInterface
        fun quit() = runOnUiThread { finishAndRemoveTask() }
    }

    private companion object {
        const val PICK_FILE = 1
        const val EDGE = 2
    }
}
