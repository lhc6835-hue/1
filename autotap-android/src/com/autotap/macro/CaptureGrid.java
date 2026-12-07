package com.autotap.macro;

import android.content.Context;
import android.graphics.PixelFormat;
import android.os.Build;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.view.WindowManager;

import java.util.ArrayList;
import java.util.List;

/**
 * Catches touches while recording without Shizuku.
 *
 * Instead of one full-screen layer, the screen is covered by a grid of small transparent windows.
 * To pass a finger on to the app, only the tile under that finger has to step aside for a moment;
 * every other tile keeps catching touches. With a single layer the whole screen went "open" for
 * a few dozen milliseconds per touch, and any other finger landing in that moment went straight
 * to the app unrecorded and clashed with the injected one: that was the jumping and wrong keys.
 */
public class CaptureGrid {

    /** Receives every finger in screen coordinates and uptime milliseconds. */
    public interface Sink {
        void down(int pointerId, float x, float y, long t);

        void move(int pointerId, float x, float y, long t);

        void up(int pointerId, float x, float y, long t);

        /** The stream of these pointers was cancelled by the system; their last positions are given. */
        void cancel();

        /** One of our own injected touches landed on a tile (it should have reached the app). */
        void injectedHit();
    }

    private static final float TILE_DP = 100;

    private final Context c;
    private final WindowManager wm;
    private final Sink sink;
    private final List<Tile> tiles = new ArrayList<>();

    public CaptureGrid(Context c, WindowManager wm, Sink sink) {
        this.c = c;
        this.wm = wm;
        this.sink = sink;
    }

    public boolean isShown() {
        return !tiles.isEmpty();
    }

    public int tileCount() {
        return tiles.size();
    }

    List<View> views() {
        List<View> out = new ArrayList<>();
        for (Tile t : tiles) out.add(t);
        return out;
    }

    public void show(int w, int h) {
        hide();
        float tile = Ui.dp(c, TILE_DP);
        int cols = Math.max(3, Math.round(w / tile));
        int rows = Math.max(4, Math.round(h / tile));
        for (int r = 0; r < rows; r++) {
            int y0 = h * r / rows, y1 = h * (r + 1) / rows;
            for (int col = 0; col < cols; col++) {
                int x0 = w * col / cols, x1 = w * (col + 1) / cols;
                Tile t = new Tile(c, x0, y0, x1 - x0, y1 - y0);
                try {
                    wm.addView(t, t.lp);
                    tiles.add(t);
                } catch (RuntimeException ignored) {
                }
            }
        }
    }

    public void hide() {
        for (Tile t : tiles) {
            try {
                wm.removeViewImmediate(t);
            } catch (RuntimeException ignored) {
            }
        }
        tiles.clear();
    }

    /** Lets an injected touch at (x, y) reach the app: the tiles at that spot stop catching. */
    public void open(float x, float y) {
        for (Tile t : tiles) {
            if (x >= t.x - 2 && x <= t.x + t.w + 2 && y >= t.y - 2 && y <= t.y + t.h + 2) t.setTouchable(false);
        }
    }

    /** All tiles catch touches again. */
    public void closeAll() {
        for (Tile t : tiles) t.setTouchable(true);
    }

    public void openAll() {
        for (Tile t : tiles) t.setTouchable(false);
    }

    private class Tile extends View {
        final int x, y, w, h;
        final WindowManager.LayoutParams lp;
        private final int[] loc = new int[2];
        private boolean touchable = true;

        Tile(Context ctx, int x, int y, int w, int h) {
            super(ctx);
            this.x = x;
            this.y = y;
            this.w = w;
            this.h = h;
            lp = new WindowManager.LayoutParams(w, h, WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY,
                    WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE
                            | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN
                            | WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS
                            | WindowManager.LayoutParams.FLAG_SPLIT_TOUCH,
                    PixelFormat.TRANSPARENT);
            lp.gravity = Gravity.TOP | Gravity.LEFT;
            lp.x = x;
            lp.y = y;
            lp.setTitle("AutoTapCapture");
            if (Build.VERSION.SDK_INT >= 28) {
                lp.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            }
        }

        void setTouchable(boolean t) {
            if (t == touchable) return;
            touchable = t;
            if (t) lp.flags &= ~WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE;
            else lp.flags |= WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE;
            try {
                wm.updateViewLayout(this, lp);
            } catch (RuntimeException ignored) {
            }
        }

        @Override
        public boolean onTouchEvent(MotionEvent e) {
            // Touches we inject ourselves come with device id -1. If one lands here, the tile did not
            // step aside in time: never record it as the user's finger.
            if (e.getDeviceId() < 0) {
                int a = e.getActionMasked();
                if (a == MotionEvent.ACTION_DOWN || a == MotionEvent.ACTION_POINTER_DOWN) sink.injectedHit();
                return false;
            }
            getLocationOnScreen(loc);
            int ox = loc[0], oy = loc[1];
            switch (e.getActionMasked()) {
                case MotionEvent.ACTION_DOWN:
                case MotionEvent.ACTION_POINTER_DOWN: {
                    int i = e.getActionIndex();
                    sink.down(e.getPointerId(i), e.getX(i) + ox, e.getY(i) + oy, e.getEventTime());
                    break;
                }
                case MotionEvent.ACTION_MOVE: {
                    int hs = e.getHistorySize();
                    for (int hi = 0; hi < hs; hi++) {
                        long ht = e.getHistoricalEventTime(hi);
                        for (int i = 0; i < e.getPointerCount(); i++) {
                            sink.move(e.getPointerId(i), e.getHistoricalX(i, hi) + ox, e.getHistoricalY(i, hi) + oy, ht);
                        }
                    }
                    for (int i = 0; i < e.getPointerCount(); i++) {
                        sink.move(e.getPointerId(i), e.getX(i) + ox, e.getY(i) + oy, e.getEventTime());
                    }
                    break;
                }
                case MotionEvent.ACTION_POINTER_UP:
                case MotionEvent.ACTION_UP: {
                    int i = e.getActionIndex();
                    sink.up(e.getPointerId(i), e.getX(i) + ox, e.getY(i) + oy, e.getEventTime());
                    break;
                }
                case MotionEvent.ACTION_CANCEL:
                    // keep what was recorded: treat the fingers as lifted where they were last seen
                    for (int i = 0; i < e.getPointerCount(); i++) {
                        sink.up(e.getPointerId(i), e.getX(i) + ox, e.getY(i) + oy, e.getEventTime());
                    }
                    sink.cancel();
                    break;
            }
            return true;
        }
    }
}
