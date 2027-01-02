package jp.yonekou.asobibako

import android.app.UiModeManager
import android.content.Context
import android.content.res.Configuration
import android.os.Build

/** 設定の「テーマ」(auto / light / dark)。起動画面にも使うので、アプリ側でも覚えておく */
object ThemeStore {
    private const val FILE = "app"
    private const val KEY = "theme"

    fun get(context: Context): String =
        context.getSharedPreferences(FILE, Context.MODE_PRIVATE).getString(KEY, "auto") ?: "auto"

    fun set(context: Context, theme: String) {
        if (theme !in setOf("auto", "light", "dark") || theme == get(context)) return
        context.getSharedPreferences(FILE, Context.MODE_PRIVATE).edit().putString(KEY, theme).apply()
        // Android 12 からは、端末に伝えておくと、次に開く時の起動画面もこの明るさになる
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            context.getSystemService(UiModeManager::class.java).setApplicationNightMode(
                when (theme) {
                    "light" -> UiModeManager.MODE_NIGHT_NO
                    "dark" -> UiModeManager.MODE_NIGHT_YES
                    else -> UiModeManager.MODE_NIGHT_AUTO   // 端末に合わせる
                },
            )
        }
    }

    /** Android 11 までは、画面を作る時に自分で明るさを入れる */
    fun wrap(base: Context): Context {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) return base
        val night = when (get(base)) {
            "light" -> Configuration.UI_MODE_NIGHT_NO
            "dark" -> Configuration.UI_MODE_NIGHT_YES
            else -> return base
        }
        return base.createConfigurationContext(Configuration().apply { uiMode = night })
    }

    fun isDark(config: Configuration): Boolean =
        config.uiMode and Configuration.UI_MODE_NIGHT_MASK == Configuration.UI_MODE_NIGHT_YES
}
