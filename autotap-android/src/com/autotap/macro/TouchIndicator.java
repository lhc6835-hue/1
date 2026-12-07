package com.autotap.macro;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Path;
import android.os.SystemClock;
import android.view.View;

import java.util.ArrayList;

/** Non-touchable full-screen layer that shows where taps/swipes are being injected. */
public class TouchIndicator extends View {

    private static class Mark {
        float[] xs, ys;
        long start, dur;
    }

    private final ArrayList<Mark> marks = new ArrayList<>();
    private final Paint ring = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint fill = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint trail = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Path path = new Path();
    private final int[] loc = new int[2];
    private final float d;
    private static final long FADE = 420;

    public TouchIndicator(Context c) {
        super(c);
        d = c.getResources().getDisplayMetrics().density;
        ring.setStyle(Paint.Style.STROKE);
        ring.setStrokeWidth(3 * d);
        ring.setColor(Ui.ACCENT2);
        fill.setColor(Ui.ACCENT);
        trail.setStyle(Paint.Style.STROKE);
        trail.setStrokeWidth(5 * d);
        trail.setStrokeCap(Paint.Cap.ROUND);
        trail.setStrokeJoin(Paint.Join.ROUND);
        trail.setColor(Ui.ACCENT2);
    }

    public void show(Macro.Gesture g, float speed) {
        long now = SystemClock.uptimeMillis();
        for (Macro.Stroke s : g.strokes) {
            Mark m = new Mark();
            m.xs = s.xs;
            m.ys = s.ys;
            m.start = now + (long) (s.offset / speed);
            m.dur = (long) (s.duration / speed);
            marks.add(m);
        }
        if (marks.size() > 60) marks.subList(0, marks.size() - 60).clear();
        invalidate();
    }

    @Override
    protected void onDraw(Canvas c) {
        getLocationOnScreen(loc);
        long now = SystemClock.uptimeMillis();
        for (int i = marks.size() - 1; i >= 0; i--) {
            Mark m = marks.get(i);
            long t = now - m.start;
            if (t < 0) continue;
            if (t > m.dur + FADE) {
                marks.remove(i);
                continue;
            }
            float fade = t <= m.dur ? 1f : 1f - (t - m.dur) / (float) FADE;
            int a = (int) (255 * fade);
            float x0 = m.xs[0] - loc[0], y0 = m.ys[0] - loc[1];
            if (m.xs.length > 1) {
                path.reset();
                path.moveTo(x0, y0);
                for (int k = 1; k < m.xs.length; k++) path.lineTo(m.xs[k] - loc[0], m.ys[k] - loc[1]);
                trail.setAlpha((int) (a * 0.7f));
                c.drawPath(path, trail);
            }
            float grow = Math.min(1f, t / (float) (m.dur + FADE));
            ring.setAlpha(a);
            fill.setAlpha((int) (a * 0.35f));
            int last = m.xs.length - 1;
            float px = (t <= m.dur ? x0 : m.xs[last] - loc[0]);
            float py = (t <= m.dur ? y0 : m.ys[last] - loc[1]);
            c.drawCircle(px, py, (16 + 14 * grow) * d, ring);
            c.drawCircle(px, py, 12 * d, fill);
        }
        if (!marks.isEmpty()) postInvalidateOnAnimation();
    }
}
