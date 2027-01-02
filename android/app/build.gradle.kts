import javax.inject.Inject

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

// 中身は web/pc-firebase をそのまま使う。ビルドのたびに写すので、Web 版を直せば次のビルドでアプリにも入る。
val webDir = rootProject.layout.projectDirectory.dir("../web/pc-firebase")
// 版の番号は Web 版(js/version.js)と同じにする
val webVersion = Regex("APP_VERSION\\s*=\\s*'([^']+)'")
    .find(webDir.file("js/version.js").asFile.readText())?.groupValues?.get(1)
    ?: error("web/pc-firebase/js/version.js に APP_VERSION がありません")

android {
    namespace = "jp.yonekou.asobibako"
    compileSdk = 35
    defaultConfig {
        applicationId = "jp.yonekou.asobibako"
        minSdk = 26
        targetSdk = 35
        versionCode = 1          // 配る時は、毎回 1 ずつ上げる
        versionName = webVersion
    }
    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
        }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
    // もう縮めてある物は、apk の中で圧縮しない(読み出しが速い)
    androidResources { noCompress += listOf("mp3", "wav", "ogg", "webp", "png", "woff2", "mp4") }
}

/** web/pc-firebase を assets/www に写し、index.html にアプリ用の js を 1 行足す */
abstract class CopyWebTask : DefaultTask() {
    @get:InputFiles
    @get:PathSensitive(PathSensitivity.RELATIVE)
    abstract val web: ConfigurableFileTree

    @get:InputFiles
    @get:PathSensitive(PathSensitivity.RELATIVE)
    abstract val extra: ConfigurableFileTree

    @get:OutputDirectory
    abstract val out: DirectoryProperty

    @get:Inject
    abstract val fs: FileSystemOperations

    @TaskAction
    fun run() {
        fs.sync {
            into(out)
            from(web) { into("www") }
            from(extra) { into("www/js") }
        }
        val index = out.file("www/index.html").get().asFile
        val html = index.readText()
        // 読み込み画面(js/loading.js)より先に動かす
        val mark = "<title>"
        check(html.split(mark).size == 2) { "index.html の <title> が見つかりません" }
        index.writeText(html.replace(mark, "<script src=\"js/android.js\"></script>\n$mark"))
    }
}

val copyWeb = tasks.register<CopyWebTask>("copyWeb") {
    web.from(webDir)
    // ルールの動画(約 320MB)は入れない。見る時に公開ページから読む
    web.exclude("assets/rule-steps/**/*.mp4")
    web.exclude("sw.js", "tools/**", "database.rules.json", "hashes.json", "diag.html", "js/diag.js")
    extra.from(layout.projectDirectory.dir("src/web"))
}

androidComponents {
    onVariants { it.sources.assets?.addGeneratedSourceDirectory(copyWeb, CopyWebTask::out) }
}
