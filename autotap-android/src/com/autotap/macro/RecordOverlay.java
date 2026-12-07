package com.autotap.macro;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RectF;
import android.os.SystemClock;
import android.view.MotionEvent;
import android.view.View;

import java.util.ArrayList;
import java.util.List;

/**
 * Full-screen transparent layer shown while recording. It captures every finger,
 * stores position + timing, and hands each finished gesture to the listener
 * (which records it and immediately re-injects it into the app underneath).
 */
public class RecordOverlay extends View {

    public interface Listener {
        void onGestureRecorded(RecGesture g);

        /** Live finger events (screen coordinates) for real-time pass-through. */
        void onFingerDown(int pointerId, float x, float y);

        void onFingerMove(int pointerId, float x, float y);

        void onFingerUp(int pointerId, float x, float y);

        void onGestureCancelled();
    }

    public static class RecStroke {
        int pointerId;
        long start;
        long end = -1;
        final ArrayList<double[]> pts = new ArrayList<>(); // {x, y, uptimeMs} (double: uptime overflows float precision)
    }

    public static class RecGesture {
        public long down;
        public final List<RecStroke> strokes = new ArrayList<>();
    }

    private static final int MAX_FINGERS = 10;

    private final Listener listener;
    private RecGesture current;
    private boolean passThrough;
    private final int[] loc = new int[2];

    private final Paint border = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint tint = new Paint();
    private final Paint trail = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint dot = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint pill = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint label = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final RectF rect = new RectF();
    private final Path path = new Path();
    private final ArrayList<float[]> ripples = new ArrayList<>(); // {x, y, startMs}
    private final float d;

    public RecordOverlay(Context c, Listener l) {
        super(c);
        listener = l;
        d = c.getResources().getDisplayMetrics().density;
        border.setStyle(Paint.Style.STROKE);
        border.setStrokeWidth(4 * d);
        border.setColor(Ui.RED);
        tint.setColor(0x10FF4D5E);
        trail.setStyle(Paint.Style.STROKE);
        trail.setStrokeWidth(5 * d);
        trail.setStrokeCap(Paint.Cap.ROUND);
        trail.setStrokeJoin(Paint.Join.ROUND);
        trail.setColor(0xCCFFFFFF);
        dot.setColor(Ui.RED);
        pill.setColor(0xE6171A21);
        label.setColor(Ui.TEXT);
        label.setTextSize(13 * d);
        label.setFakeBoldText(true);
    }

    /** Shows a ripple where a finger landed (used when touches are read passively). */
    public void ripple(float screenX, float screenY) {
        getLocationOnScreen(loc);
        ripples.add(new float[]{screenX, screenY, SystemClock.uptimeMillis()});
        invalidate();
    }

    public void setPassThrough(boolean p) {
        passThrough = p;
        invalidate();
    }

    @Override
    public boolean onTouchEvent(MotionEvent e) {
        getLocationOnScreen(loc);
        long now = SystemClock.uptimeMillis();
        int action = e.getActionMasked();
        switch (action) {
            case MotionEvent.ACTION_DOWN:
                current = new RecGesture();
                current.down = now;
                startStroke(e, e.getActionIndex(), now);
                break;
            case MotionEvent.ACTION_POINTER_DOWN:
                if (current != null) startStroke(e, e.getActionIndex(), now);
                break;
            case MotionEvent.ACTION_MOVE:
                if (current != null) addMoves(e);
                break;
            case MotionEvent.ACTION_POINTER_UP:
                if (current != null) endStroke(e, e.getActionIndex(), now);
                break;
            case MotionEvent.ACTION_UP:
                if (current != null) {
                    endStroke(e, e.getActionIndex(), now);
                    for (RecStroke s : current.strokes) if (s.end < 0) s.end = now;
                    RecGesture done = current;
                    current = null;
                    listener.onGestureRecorded(done);
                }
                break;
            case MotionEvent.ACTION_CANCEL:
                if (current != null) listener.onGestureCancelled();
                current = null;
                break;
        }
        invalidate();
        return true;
    }

    private RecStroke strokeFor(int pointerId) {
        if (current == null) return null;
        for (RecStroke s : current.strokes) if (s.pointerId == pointerId && s.end < 0) return s;
        return null;
    }

    private void startStroke(MotionEvent e, int idx, long now) {
        if (current.strokes.size() >= MAX_FINGERS) return;
        RecStroke s = new RecStroke();
        s.pointerId = e.getPointerId(idx);
        s.start = now;
        float x = e.getX(idx) + loc[0], y = e.getY(idx) + loc[1];
        s.pts.add(new double[]{x, y, now});
        current.strokes.add(s);
        ripples.add(new float[]{x, y, now});
        listener.onFingerDown(s.pointerId, x, y);
    }

    private void addMoves(MotionEvent e) {
        int hs = e.getHistorySize();
        for (int i = 0; i < e.getPointerCount(); i++) {
            RecStroke s = strokeFor(e.getPointerId(i));
            if (s == null) continue;
            for (int h = 0; h < hs; h++) {
                float hx = e.getHistoricalX(i, h) + loc[0], hy = e.getHistoricalY(i, h) + loc[1];
                if (add(s, hx, hy, e.getHistoricalEventTime(h))) listener.onFingerMove(s.pointerId, hx, hy);
            }
            float x = e.getX(i) + loc[0], y = e.getY(i) + loc[1];
            if (add(s, x, y, e.getEventTime())) listener.onFingerMove(s.pointerId, x, y);
        }
    }

    private boolean add(RecStroke s, float x, float y, long t) {
        double[] last = s.pts.get(s.pts.size() - 1);
        if (Math.abs(last[0] - x) < 0.5f && Math.abs(last[1] - y) < 0.5f) return false;
        s.pts.add(new double[]{x, y, Math.max(t, last[2])});
        return true;
    }

    private void endStroke(MotionEvent e, int idx, long now) {
        RecStroke s = strokeFor(e.getPointerId(idx));
        if (s == null) return;
        float x = e.getX(idx) + loc[0], y = e.getY(idx) + loc[1];
        add(s, x, y, now);
        s.end = now;
        listener.onFingerUp(s.pointerId, x, y);
    }

    @Override
    protected void onDraw(Canvas c) {
        float w = getWidth(), h = getHeight();
        float half = border.getStrokeWidth() / 2f;
        rect.set(half, half, w - half, h - half);
        c.drawRoundRect(rect, 18 * d, 18 * d, border);

        // label pill at the top
        String txt = "  녹화 중";
        float tw = label.measureText(txt);
        float ph = 30 * d, pw = tw + 30 * d;
        float px = (w - pw) / 2f, py = 44 * d;
        rect.set(px, py, px + pw, py + ph);
        c.drawRoundRect(rect, ph / 2, ph / 2, pill);
        long now = SystemClock.uptimeMillis();
        dot.setAlpha((now / 500) % 2 == 0 ? 255 : 90);
        c.drawCircle(px + 16 * d, py + ph / 2, 5 * d, dot);
        dot.setAlpha(255);
        c.drawText(txt, px + 18 * d, py + ph / 2 + label.getTextSize() * 0.36f, label);

        // live finger trails
        if (current != null) {
            for (RecStroke s : current.strokes) {
                path.reset();
                for (int i = 0; i < s.pts.size(); i++) {
                    double[] p = s.pts.get(i);
                    if (i == 0) path.moveTo((float) p[0] - loc[0], (float) p[1] - loc[1]);
                    else path.lineTo((float) p[0] - loc[0], (float) p[1] - loc[1]);
                }
                c.drawPath(path, trail);
                double[] lp = s.pts.get(s.pts.size() - 1);
                c.drawCircle((float) lp[0] - loc[0], (float) lp[1] - loc[1], 9 * d, dot);
            }
        }

        // ripples where fingers touched down
        for (int i = ripples.size() - 1; i >= 0; i--) {
            float[] r = ripples.get(i);
            float t = (now - r[2]) / 450f;
            if (t >= 1f) {
                ripples.remove(i);
                continue;
            }
            border.setAlpha((int) (255 * (1 - t)));
            c.drawCircle(r[0] - loc[0], r[1] - loc[1], (14 + 26 * t) * d, border);
        }
        border.setAlpha(255);
        if (!ripples.isEmpty()) postInvalidateOnAnimation();
        else if (current == null) postInvalidateDelayed(500); // blink the dot only
    }
}
