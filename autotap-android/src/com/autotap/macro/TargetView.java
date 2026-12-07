package com.autotap.macro;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.view.View;

/** Draggable crosshair marker used by the auto clicker. The tap lands on its center. */
public class TargetView extends View {
    private int number;
    private boolean active;
    private final Paint ring = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint fill = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint badge = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint num = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final float d;

    public TargetView(Context c, int number) {
        super(c);
        this.number = number;
        d = c.getResources().getDisplayMetrics().density;
        ring.setStyle(Paint.Style.STROKE);
        ring.setStrokeWidth(2.5f * d);
        ring.setStrokeCap(Paint.Cap.ROUND);
        num.setColor(0xFFFFFFFF);
        num.setTextSize(11 * d);
        num.setFakeBoldText(true);
        num.setTextAlign(Paint.Align.CENTER);
    }

    public void setNumber(int n) {
        number = n;
        invalidate();
    }

    /** While clicking, the marker turns translucent and green. */
    public void setRunning(boolean running) {
        active = running;
        setAlpha(running ? 0.55f : 1f);
        invalidate();
    }

    @Override
    protected void onDraw(Canvas c) {
        float w = getWidth(), h = getHeight();
        float cx = w / 2f, cy = h / 2f;
        float r = Math.min(w, h) / 2f - 8 * d;
        int col = active ? Ui.GREEN : Ui.ACCENT;
        fill.setColor((col & 0x00FFFFFF) | 0x33000000);
        ring.setColor(col);
        c.drawCircle(cx, cy, r, fill);
        c.drawCircle(cx, cy, r, ring);
        float g = r * 0.45f;
        c.drawLine(cx, cy - r - 5 * d, cx, cy - g, ring);
        c.drawLine(cx, cy + g, cx, cy + r + 5 * d, ring);
        c.drawLine(cx - r - 5 * d, cy, cx - g, cy, ring);
        c.drawLine(cx + g, cy, cx + r + 5 * d, cy, ring);
        fill.setColor(0xFFFFFFFF);
        c.drawCircle(cx, cy, 2.2f * d, fill);

        float br = 9 * d;
        float bx = cx + r * 0.72f, by = cy - r * 0.72f;
        badge.setColor(col);
        c.drawCircle(bx, by, br, badge);
        c.drawText(String.valueOf(number), bx, by + num.getTextSize() * 0.36f, num);
    }
}
