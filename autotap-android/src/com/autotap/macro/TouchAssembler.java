package com.autotap.macro;

import java.util.HashMap;
import java.util.Map;

/**
 * Builds recorded gestures out of single-finger events coming from the capture grid
 * (each finger may be caught by a different tile). A gesture lasts from the first finger
 * down until the last finger is lifted.
 */
public class TouchAssembler implements CaptureGrid.Sink {

    private static final int MAX_FINGERS = 10;

    private final RecordOverlay.Listener l;
    private RecordOverlay.RecGesture current;
    private final Map<Integer, RecordOverlay.RecStroke> active = new HashMap<>();
    private Runnable onInjectedHit;

    public void setOnInjectedHit(Runnable r) {
        onInjectedHit = r;
    }

    public TouchAssembler(RecordOverlay.Listener l) {
        this.l = l;
    }

    public void reset() {
        current = null;
        active.clear();
    }

    @Override
    public void down(int pid, float x, float y, long t) {
        if (active.containsKey(pid)) up(pid, x, y, t); // missed lift: close the old stroke first
        if (current == null) {
            current = new RecordOverlay.RecGesture();
            current.down = t;
        }
        if (current.strokes.size() >= MAX_FINGERS) return;
        RecordOverlay.RecStroke s = new RecordOverlay.RecStroke();
        s.pointerId = pid;
        s.start = t;
        s.pts.add(new double[]{x, y, t});
        current.strokes.add(s);
        active.put(pid, s);
        l.onFingerDown(pid, x, y);
    }

    @Override
    public void move(int pid, float x, float y, long t) {
        RecordOverlay.RecStroke s = active.get(pid);
        if (s == null) return;
        if (add(s, x, y, t)) l.onFingerMove(pid, x, y);
    }

    @Override
    public void up(int pid, float x, float y, long t) {
        RecordOverlay.RecStroke s = active.remove(pid);
        if (s == null) return;
        add(s, x, y, t);
        double[] last = s.pts.get(s.pts.size() - 1);
        s.end = (long) Math.max(t, last[2]);
        l.onFingerUp(pid, x, y);
        if (active.isEmpty() && current != null) {
            RecordOverlay.RecGesture done = current;
            current = null;
            l.onGestureRecorded(done);
        }
    }

    @Override
    public void cancel() {
        // fingers were already closed by up(); just tell the live forwarder to start over
        l.onGestureCancelled();
    }

    @Override
    public void injectedHit() {
        if (onInjectedHit != null) onInjectedHit.run();
    }

    private static boolean add(RecordOverlay.RecStroke s, float x, float y, long t) {
        double[] last = s.pts.get(s.pts.size() - 1);
        if (Math.abs(last[0] - x) < 0.5 && Math.abs(last[1] - y) < 0.5) return false;
        s.pts.add(new double[]{x, y, Math.max(t, last[2])});
        return true;
    }
}
