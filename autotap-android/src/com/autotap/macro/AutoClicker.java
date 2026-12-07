package com.autotap.macro;

import android.accessibilityservice.AccessibilityService;
import android.accessibilityservice.GestureDescription;
import android.graphics.PointF;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;

import java.util.ArrayList;
import java.util.List;

/** Taps a list of points in order, one after another, at a fixed interval. */
public class AutoClicker {

    public interface Listener {
        void onClickProgress(long clicks, int cycle, int cycles);
        void onClickDispatch(Macro.Gesture g);
        void onClickFinished(String message);

        void onClickPaused(boolean paused);
    }

    private Player.Gate gate;
    private boolean paused;

    public void setGate(Player.Gate g) {
        gate = g;
    }

    private final AccessibilityService svc;
    private final Handler h = new Handler(Looper.getMainLooper());
    private final Listener listener;

    private final List<PointF> points = new ArrayList<>();
    private long interval, press;
    private int cycles, cycle, index;
    private long clicks, lastStart;
    private boolean running;
    private int token;

    public AutoClicker(AccessibilityService svc, Listener l) {
        this.svc = svc;
        this.listener = l;
    }

    public boolean isRunning() {
        return running;
    }

    public void start(List<PointF> pts, long interval, int cycles, long press) {
        stop(null);
        points.clear();
        points.addAll(pts);
        if (points.isEmpty()) return;
        this.interval = Math.max(1, interval);
        this.cycles = cycles;
        this.press = Math.max(1, press);
        cycle = 0;
        index = 0;
        clicks = 0;
        lastStart = -1;
        paused = false;
        running = true;
        token++;
        listener.onClickProgress(clicks, cycle, cycles);
        schedule();
    }

    public void stop(String message) {
        boolean was = running;
        running = false;
        token++;
        h.removeCallbacksAndMessages(null);
        if (was && message != null) listener.onClickFinished(message);
    }

    private void schedule() {
        if (!running) return;
        if (index >= points.size()) {
            index = 0;
            cycle++;
            if (cycles > 0 && cycle >= cycles) {
                stop("클릭 완료 (" + clicks + "번)");
                return;
            }
        }
        long wait = lastStart < 0 ? 0 : Math.max(0, lastStart + interval - SystemClock.uptimeMillis());
        h.postDelayed(dispatch, wait);
    }

    private final Runnable dispatch = new Runnable() {
        @Override
        public void run() {
            if (!running) return;
            if (gate != null && !gate.canRun()) {
                if (!paused) {
                    paused = true;
                    listener.onClickPaused(true);
                }
                h.postDelayed(this, 300);
                return;
            }
            if (paused) {
                paused = false;
                listener.onClickPaused(false);
            }
            PointF p = points.get(index);
            lastStart = SystemClock.uptimeMillis();
            final int t = token;
            GestureDescription gd = Macro.tap(p.x, p.y, press);
            boolean ok = svc.dispatchGesture(gd, new AccessibilityService.GestureResultCallback() {
                @Override
                public void onCompleted(GestureDescription gestureDescription) {
                    if (t == token) next();
                }

                @Override
                public void onCancelled(GestureDescription gestureDescription) {
                    if (t == token) next();
                }
            }, h);
            if (!ok) {
                stop("입력 실패: 접근성 권한을 확인하세요");
                return;
            }
            listener.onClickDispatch(Macro.tapGesture(p.x, p.y, press));
        }
    };

    private void next() {
        clicks++;
        index++;
        listener.onClickProgress(clicks, cycle, cycles);
        schedule();
    }
}
