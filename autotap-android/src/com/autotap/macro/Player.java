package com.autotap.macro;

import android.accessibilityservice.AccessibilityService;
import android.accessibilityservice.GestureDescription;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;

/**
 * Replays a macro: each gesture is injected at its recorded time (scaled by speed),
 * waiting for the previous one to finish so gestures never cancel each other.
 */
public class Player {

    public interface Listener {
        void onPlayProgress(int loop, int repeats, int index, int count);
        void onPlayDispatch(Macro.Gesture g, float speed);
        void onPlayFinished(String message);
    }

    private final AccessibilityService svc;
    private final Handler h = new Handler(Looper.getMainLooper());
    private final Listener listener;

    private Macro macro;
    private float speed;
    private int repeats;
    private long loopDelay;
    private int index, loop;
    private long loopStart;
    private boolean running;
    private int token;

    public Player(AccessibilityService svc, Listener l) {
        this.svc = svc;
        this.listener = l;
    }

    public boolean isRunning() {
        return running;
    }

    public void start(Macro m, float speed, int repeats, long loopDelay) {
        stop(null);
        this.macro = m;
        this.speed = speed <= 0 ? 1f : speed;
        this.repeats = repeats;
        this.loopDelay = loopDelay;
        index = 0;
        loop = 0;
        loopStart = SystemClock.uptimeMillis();
        running = true;
        token++;
        listener.onPlayProgress(loop, repeats, index, macro.gestures.size());
        schedule();
    }

    public void stop(String message) {
        boolean was = running;
        running = false;
        token++;
        h.removeCallbacksAndMessages(null);
        if (was && message != null) listener.onPlayFinished(message);
    }

    private void schedule() {
        if (!running) return;
        if (index >= macro.gestures.size()) {
            loop++;
            if (repeats > 0 && loop >= repeats) {
                stop("재생 완료 (" + repeats + "회)");
                return;
            }
            index = 0;
            loopStart = SystemClock.uptimeMillis() + loopDelay;
            listener.onPlayProgress(loop, repeats, index, macro.gestures.size());
        }
        Macro.Gesture first = macro.gestures.get(0);
        Macro.Gesture g = macro.gestures.get(index);
        long target = loopStart + (long) ((g.start - first.start) / speed);
        long wait = Math.max(0, target - SystemClock.uptimeMillis());
        h.postDelayed(dispatch, wait);
    }

    private final Runnable dispatch = new Runnable() {
        @Override
        public void run() {
            if (!running) return;
            final Macro.Gesture g = macro.gestures.get(index);
            GestureDescription gd;
            try {
                gd = Macro.build(g, speed);
            } catch (RuntimeException e) {
                gd = null;
            }
            if (gd == null) {
                next();
                return;
            }
            final int t = token;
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
                stop("동작을 입력하지 못했어요. 접근성 권한을 확인해 주세요.");
                return;
            }
            listener.onPlayDispatch(g, speed);
        }
    };

    private void next() {
        index++;
        if (index < macro.gestures.size()) {
            listener.onPlayProgress(loop, repeats, index, macro.gestures.size());
        }
        schedule();
    }
}
