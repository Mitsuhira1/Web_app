package jp.yonekou.asobibako

import android.content.res.AssetManager
import android.net.Uri
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import java.io.ByteArrayInputStream
import java.io.IOException
import java.io.InputStream

/**
 * アプリに入れた Web 版のファイル(assets/www)を、公開ページと同じ住所で返す。
 * 同じ住所にするのは、通信対戦(Firebase)を Web 版とまったく同じ条件で動かすためと、
 * アプリに入れていないルールの動画だけを、そのまま公開ページから読めるようにするため。
 */
class WebFiles(private val assets: AssetManager) {

    /** アプリに入っていれば、その中身。入っていなければ null(ふつうにネットから読む) */
    fun open(request: WebResourceRequest): WebResourceResponse? {
        if (request.method != "GET") return null
        val path = localPath(request.url) ?: return null
        val stream = try {
            assets.open("www/$path")
        } catch (e: IOException) {
            return null
        }
        val type = mimeType(path)
        val charset = if (type.startsWith("text/") || type.endsWith("json")) "utf-8" else null
        val headers = mutableMapOf("Cache-Control" to "no-cache", "Accept-Ranges" to "bytes")
        val range = request.requestHeaders.entries.firstOrNull { it.key.equals("Range", ignoreCase = true) }?.value
            ?: return WebResourceResponse(type, charset, 200, "OK", headers, stream)
        return part(stream, range, type, charset, headers)
    }

    /** 音と動画は、途中から読まれることがある(繰り返し・頭出し) */
    private fun part(
        stream: InputStream, range: String, type: String, charset: String?, headers: MutableMap<String, String>,
    ): WebResourceResponse {
        val all = stream.use { it.readBytes() }
        val m = Regex("bytes=(\\d*)-(\\d*)").matchEntire(range.trim())
        val from = m?.groupValues?.get(1)?.toIntOrNull()
        val to = m?.groupValues?.get(2)?.toIntOrNull()
        val start = from ?: if (to != null) maxOf(0, all.size - to) else 0
        val end = if (from != null && to != null) minOf(to, all.size - 1) else all.size - 1
        if (start > end) {
            headers["Content-Range"] = "bytes */${all.size}"
            return WebResourceResponse(type, charset, 416, "Range Not Satisfiable", headers, ByteArrayInputStream(ByteArray(0)))
        }
        headers["Content-Range"] = "bytes $start-$end/${all.size}"
        headers["Content-Length"] = (end - start + 1).toString()
        return WebResourceResponse(
            type, charset, 206, "Partial Content", headers, ByteArrayInputStream(all, start, end - start + 1),
        )
    }

    private fun localPath(url: Uri): String? {
        if (!isHome(url)) return null
        val path = url.path.orEmpty().removePrefix(BASE_PATH)
        if (path.split('/').any { it == ".." }) return null
        return path.ifEmpty { "index.html" }
    }

    companion object {
        private const val HOST = "mitsuhira1.github.io"
        private const val BASE_PATH = "/Web_app/pc-firebase/"
        const val START_URL = "https://$HOST$BASE_PATH"

        /** あそび箱のページか(ほかのページは、ブラウザで開く) */
        fun isHome(url: Uri): Boolean =
            url.scheme == "https" && url.host == HOST && url.path.orEmpty().startsWith(BASE_PATH)

        // 端末の対応表には mjs・woff2 などが無いことがあり、型が違うと js が動かないので、ここで決める
        private fun mimeType(path: String): String = when (path.substringAfterLast('.', "").lowercase()) {
            "html" -> "text/html"
            "js", "mjs" -> "text/javascript"
            "css" -> "text/css"
            "json" -> "application/json"
            "webmanifest" -> "application/manifest+json"
            "svg" -> "image/svg+xml"
            "png" -> "image/png"
            "jpg", "jpeg" -> "image/jpeg"
            "webp" -> "image/webp"
            "woff2" -> "font/woff2"
            "mp3" -> "audio/mpeg"
            "wav" -> "audio/wav"
            "ogg" -> "audio/ogg"
            "mp4" -> "video/mp4"
            "txt" -> "text/plain"
            else -> "application/octet-stream"
        }
    }
}
