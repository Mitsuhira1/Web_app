# 画面の js から呼ぶ物は、名前を変えない・消さない
-keepclassmembers class * { @android.webkit.JavascriptInterface <methods>; }
