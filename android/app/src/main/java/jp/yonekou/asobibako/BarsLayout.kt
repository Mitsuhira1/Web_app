package jp.yonekou.asobibako

import android.content.Context
import android.graphics.Canvas
import android.graphics.Paint
import android.os.Build
import android.view.WindowInsets
import android.widget.FrameLayout

/**
 * 時刻・戻るの帯・カメラの穴・キーボードの分だけ内側に寄せて Web の画面を置き、
 * 空いた所を、画面のいちばん上・いちばん下と同じ色で塗る。
 */
class BarsLayout(context: Context) : FrameLayout(context) {
    private val paint = Paint()
    private var top = 0
    private var bottom = 0

    init {
        setWillNotDraw(false)
    }

    fun setColors(top: Int, bottom: Int) {
        this.top = top
        this.bottom = bottom
        invalidate()
    }

    override fun onDraw(canvas: Canvas) {
        canvas.drawColor(bottom)
        paint.color = top
        canvas.drawRect(0f, 0f, width.toFloat(), paddingTop.toFloat(), paint)
    }

    override fun onApplyWindowInsets(insets: WindowInsets): WindowInsets {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            val i = insets.getInsets(
                WindowInsets.Type.systemBars() or WindowInsets.Type.displayCutout() or WindowInsets.Type.ime(),
            )
            setPadding(i.left, i.top, i.right, i.bottom)
            return WindowInsets.CONSUMED
        }
        @Suppress("DEPRECATION")
        setPadding(
            insets.systemWindowInsetLeft, insets.systemWindowInsetTop,
            insets.systemWindowInsetRight, insets.systemWindowInsetBottom,
        )
        @Suppress("DEPRECATION")
        return insets.consumeSystemWindowInsets()
    }
}
