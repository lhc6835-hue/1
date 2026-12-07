package com.autotap.macro;

import android.accessibilityservice.AccessibilityService;
import android.accessibilityservice.GestureDescription;
import android.graphics.Path;
import android.os.Handler;
import android.os.SystemClock;

import java.util.ArrayList;
import java.util.Iterator;
import java.util.LinkedHashMap;

/**
 * Streams the fingers captured by the record overlay into the app underneath while they move,
 * using continued strokes (small ~16 ms segments), instead of replaying the whole gesture after
 * the finger lifts. Each finger becomes one injected pointer.
 *
 * Rules of the system gesture injector that this follows:
 *  - a continued stroke must start exactly (bit-for-bit) where the previous segment ended, so all
 *    coordinates are rounded to whole pixels, which the path math reproduces exactly;
 *  - a continuation must continue every stroke that is still down and cannot add new ones, so when
 *    another finger lands, all fingers are restarted together as one new gesture.
 *
 * The capture layer must not catch the spot where a new injected pointer goes down (otherwise the
 * injected touch would land on the layer itself). Only the spots being pressed are opened, and only
 * until the injected pointer is down; fingers already on the layer keep sending their events to it.
 */
public class LiveForwarder {

    public interface Host {
        /** Stop catching touches at this screen point (an injected pointer is about to go down there). */
        void openCapture(float x, float y);

        /** Catch touches everywhere again. */
        void closeCapture();

        /** AccessibilityService.dispatchGesture (kept behind an interface so it can be tested). */
        boolean dispatch(GestureDescription g, AccessibilityService.GestureResultCallback cb, Handler h);
    }

    // time for a window flag change to reach the input system; grows if a touch arrives too early
    private static final long SETTLE_START_MS = 32, SETTLE_MAX_MS = 90;
    private long settleMs = SETTLE_START_MS;
    private static final long SEGMENT_MS = 16;
    private static final long FIRST_SEGMENT_MS = 8;   // short, so the opened spot closes again quickly
    private static final int MAX_POINTS_PER_SEGMENT = 12;

    private static class Finger {
        GestureDescription.StrokeDescription last; // null until first sent
        float lx, ly;                               // end point of the last sent segment
        final ArrayList<float[]> pending = new ArrayList<>();
        boolean ended;
    }

    private final Handler h;
    private final Host host;

    private final LinkedHashMap<Integer, Finger> fingers = new LinkedHashMap<>();
    private boolean inFlight;
    private boolean flushQueued;
    private long untouchableSince = -1;
    private long lastSend;
    private int token;
    private int failures;

    public LiveForwarder(Handler h, Host host) {
        this.h = h;
        this.host = host;
    }

    /** Our injected touch hit the capture layer: it needs more time to step aside on this device. */
    public void injectedTooEarly() {
        settleMs = Math.min(SETTLE_MAX_MS, settleMs + 12);
    }

    public long settleMs() {
        return settleMs;
    }

    /** Too many rejected segments: the caller should fall back to forwarding after release. */
    public boolean isBroken() {
        return failures >= 3;
    }

    public void reset() {
        token++;
        fingers.clear();
        inFlight = false;
        flushQueued = false;
        h.removeCallbacks(flushRunnable);
        if (untouchableSince >= 0) {
            untouchableSince = -1;
            host.closeCapture();
        }
    }

    /**
     * Opens the capture layer wherever a pointer is about to be (re)pressed: the new fingers, and the
     * fingers that are already down, because adding a finger restarts all of them.
     */
    private void openForPress() {
        for (Finger f : fingers.values()) {
            if (f.last == null) {
                if (!f.pending.isEmpty()) host.openCapture(f.pending.get(0)[0], f.pending.get(0)[1]);
            } else if (!f.ended) {
                host.openCapture(f.lx, f.ly);
            }
        }
        untouchableSince = SystemClock.uptimeMillis();
    }

    private static float px(float v) {
        return Math.max(0, Math.round(v));
    }

    public void down(int pid, float x, float y) {
        Finger f = new Finger();
        f.pending.add(new float[]{px(x), px(y)});
        fingers.put(pid, f);
        openForPress();
        queueFlush();
    }

    public void move(int pid, float x, float y) {
        Finger f = fingers.get(pid);
        if (f == null || f.ended) return;
        f.pending.add(new float[]{px(x), px(y)});
        queueFlush();
    }

    public void up(int pid, float x, float y) {
        Finger f = fingers.get(pid);
        if (f == null) return;
        f.pending.add(new float[]{px(x), px(y)});
        f.ended = true;
        queueFlush();
    }

    private boolean hasNewFinger() {
        for (Finger f : fingers.values()) if (f.last == null) return true;
        return false;
    }

    private void queueFlush() {
        if (flushQueued || inFlight) return;
        long now = SystemClock.uptimeMillis();
        long at = lastSend + SEGMENT_MS;
        if (hasNewFinger() && untouchableSince >= 0) at = Math.max(at, untouchableSince + settleMs);
        flushQueued = true;
        h.postDelayed(flushRunnable, Math.max(0, at - now));
    }

    private final Runnable flushRunnable = new Runnable() {
        @Override
        public void run() {
            flushQueued = false;
            flush();
        }
    };

    private void flush() {
        if (inFlight || fingers.isEmpty()) return;
        // a new finger needs the overlay to be out of the way first
        boolean restart = hasNewFinger();
        if (restart && untouchableSince < 0) {
            openForPress();
            queueFlush();
            return;
        }
        if (restart) {
            // new strokes cannot join a continuing gesture: restart every finger that is down
            Iterator<Finger> it = fingers.values().iterator();
            while (it.hasNext()) {
                Finger f = it.next();
                if (f.last == null) continue;
                if (f.ended) {
                    it.remove(); // lifting anyway; the restart releases it
                } else {
                    f.last = null;
                    f.pending.add(0, new float[]{f.lx, f.ly});
                }
            }
        }
        long now = SystemClock.uptimeMillis();
        long dur = Math.max(1, Math.min(restart ? FIRST_SEGMENT_MS : SEGMENT_MS, now - lastSend));
        GestureDescription.Builder b = new GestureDescription.Builder();
        int max = GestureDescription.getMaxStrokeCount();
        final ArrayList<Finger> sent = new ArrayList<>();
        final ArrayList<GestureDescription.StrokeDescription> strokes = new ArrayList<>();
        boolean anyNew = false;
        for (Finger f : fingers.values()) {
            if (sent.size() >= max) break;
            if (f.last == null && f.pending.isEmpty()) continue;
            Path p = new Path();
            float sx, sy;
            if (f.last == null) {
                float[] first = f.pending.remove(0);
                sx = first[0];
                sy = first[1];
                anyNew = true;
            } else {
                sx = f.lx;
                sy = f.ly;
            }
            p.moveTo(sx, sy);
            float ex = sx, ey = sy;
            int n = f.pending.size();
            int step = Math.max(1, (int) Math.ceil(n / (double) MAX_POINTS_PER_SEGMENT));
            for (int i = 0; i < n; i += step) {
                float[] pt = f.pending.get(i);
                p.lineTo(pt[0], pt[1]);
                ex = pt[0];
                ey = pt[1];
            }
            if (n > 0) {
                float[] lastPt = f.pending.get(n - 1);
                if (lastPt[0] != ex || lastPt[1] != ey) p.lineTo(lastPt[0], lastPt[1]);
                ex = lastPt[0];
                ey = lastPt[1];
            } else {
                p.lineTo(sx, sy); // finger held still: keep it down
            }
            f.pending.clear();
            boolean cont = !f.ended;
            GestureDescription.StrokeDescription sd;
            try {
                sd = f.last == null
                        ? new GestureDescription.StrokeDescription(p, 0, dur, cont)
                        : f.last.continueStroke(p, 0, dur, cont);
            } catch (RuntimeException e) {
                continue;
            }
            b.addStroke(sd);
            f.lx = ex;
            f.ly = ey;
            sent.add(f);
            strokes.add(sd);
        }
        if (sent.isEmpty()) return;
        final boolean includedNew = anyNew;
        final int t = token;
        inFlight = true;
        lastSend = now;
        boolean ok;
        try {
            ok = host.dispatch(b.build(), new AccessibilityService.GestureResultCallback() {
                @Override
                public void onCompleted(GestureDescription d) {
                    if (t != token) return;
                    finished(sent, strokes, includedNew, true);
                }

                @Override
                public void onCancelled(GestureDescription d) {
                    if (t != token) return;
                    finished(sent, strokes, includedNew, false);
                }
            }, h);
        } catch (RuntimeException e) {
            ok = false;
        }
        if (!ok) {
            failures++;
            inFlight = false;
            reset();
        }
    }

    private void finished(ArrayList<Finger> sent, ArrayList<GestureDescription.StrokeDescription> strokes,
                          boolean includedNew, boolean completed) {
        inFlight = false;
        if (!completed) {
            // the stream was interrupted: restart the fingers that are still down as fresh strokes
            failures++;
            for (Finger f : sent) {
                if (!f.ended) {
                    f.last = null;
                    f.pending.add(0, new float[]{f.lx, f.ly});
                }
            }
            if (hasNewFinger()) openForPress();
        } else {
            failures = 0;
            for (int i = 0; i < sent.size(); i++) sent.get(i).last = strokes.get(i);
        }
        Iterator<Finger> it = fingers.values().iterator();
        while (it.hasNext()) {
            Finger f = it.next();
            if (f.ended && f.pending.isEmpty() && (sent.contains(f) || f.last == null)) it.remove();
        }
        // injected pointers are now pinned to the app; let the overlay catch new fingers again
        if ((includedNew || fingers.isEmpty()) && !hasNewFinger() && untouchableSince >= 0) {
            untouchableSince = -1;
            host.closeCapture();
        }
        if (!fingers.isEmpty()) {
            boolean pending = false;
            for (Finger f : fingers.values()) if (!f.pending.isEmpty() || f.last == null) pending = true;
            if (pending) queueFlush();
        }
    }
}
