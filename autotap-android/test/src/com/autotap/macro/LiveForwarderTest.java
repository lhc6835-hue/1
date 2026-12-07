package com.autotap.macro;

import android.accessibilityservice.AccessibilityService;
import android.accessibilityservice.GestureDescription;
import android.os.Handler;
import android.os.Looper;
import android.view.accessibility.AccessibilityEvent;

import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.Robolectric;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.Shadows;
import org.robolectric.annotation.Config;
import org.robolectric.shadows.ShadowLooper;
import org.robolectric.shadows.ShadowPath;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import static org.junit.Assert.*;

/**
 * Drives LiveForwarder against a fake service that enforces the same continuation rules as the
 * system's MotionEventInjector (exact start point, all live strokes continued, no new strokes
 * mixed into a continuation).
 */
@RunWith(RobolectricTestRunner.class)
@Config(sdk = 27, manifest = "AndroidManifest.xml", packageName = "com.autotap.macro")
public class LiveForwarderTest {

    /** Plays the system's role: checks every dispatched gesture like MotionEventInjector does. */
    public class FakeService implements LiveForwarder.Host {
        final Handler h = new Handler(Looper.getMainLooper());
        /** stroke id -> {endX, endY, stillDown} from the last completed dispatch */
        Map<Integer, float[]> live = new HashMap<>();
        final List<String> log = new ArrayList<>();
        int dispatches, restarts, rejected;

        final List<String> opened = new ArrayList<>();

        @Override
        public void openCapture(float x, float y) {
            touchable.add(false);
            opened.add((int) x + "," + (int) y);
        }

        @Override
        public void closeCapture() {
            touchable.add(true);
        }

        @Override
        public boolean dispatch(final GestureDescription gd, final AccessibilityService.GestureResultCallback cb, Handler handler) {
            dispatches++;
            boolean anyCont = false, anyNew = false, ok = true;
            long maxDur = 0;
            Map<Integer, float[]> next = new HashMap<>();
            int continued = 0;
            StringBuilder sb = new StringBuilder();
            for (int i = 0; i < gd.getStrokeCount(); i++) {
                GestureDescription.StrokeDescription s = gd.getStroke(i);
                List<ShadowPath.Point> pts = Shadows.shadowOf(s.getPath()).getPoints();
                ShadowPath.Point first = pts.get(0), last = pts.get(pts.size() - 1);
                assertEquals("integer coords", Math.round(first.getX()), first.getX(), 0f);
                assertEquals("integer coords", Math.round(last.getY()), last.getY(), 0f);
                int cid = s.getContinuedStrokeId();
                if (cid >= 0) {
                    anyCont = true;
                    float[] prev = live.get(cid);
                    if (prev == null || prev[0] != first.getX() || prev[1] != first.getY()) ok = false;
                    continued++;
                } else {
                    anyNew = true;
                }
                if (s.willContinue()) next.put(s.getId(), new float[]{last.getX(), last.getY()});
                maxDur = Math.max(maxDur, s.getStartTime() + s.getDuration());
                sb.append(cid >= 0 ? "C" : "N").append(s.willContinue() ? "+" : ".")
                  .append("(").append((int) first.getX()).append(",").append((int) first.getY()).append("->")
                  .append((int) last.getX()).append(",").append((int) last.getY()).append(") ");
            }
            if (anyCont && (anyNew || continued != live.size())) ok = false;
            if (!anyCont && !live.isEmpty()) restarts++;
            log.add((ok ? "" : "REJECT ") + sb);
            if (!ok) {
                rejected++;
                live.clear();
                h.post(new Runnable() { public void run() { cb.onCancelled(gd); } });
                return true;
            }
            live = next;
            h.postDelayed(new Runnable() { public void run() { cb.onCompleted(gd); } }, maxDur);
            return true;
        }
    }

    private FakeService svc;
    private final List<Boolean> touchable = new ArrayList<>();
    private LiveForwarder lf;

    private void setUp() {
        svc = new FakeService();
        lf = new LiveForwarder(new Handler(Looper.getMainLooper()), svc);
    }

    private static void advance(long ms) {
        ShadowLooper.idleMainLooper(ms);
    }

    private void print(String name) {
        System.out.println("=== " + name + "  touchable=" + touchable);
        for (String l : svc.log) System.out.println("   " + l);
    }

    @Test
    public void swipeStreamsInSmallContinuedSegments() {
        setUp();
        lf.down(0, 100.4f, 200.6f);
        advance(5);
        assertEquals(Boolean.FALSE, touchable.get(0));
        assertEquals("waits for the window to stop catching touches", 0, svc.dispatches);
        advance(25);
        assertEquals(1, svc.dispatches);
        for (int i = 1; i <= 8; i++) {
            lf.move(0, 100 + i * 30.3f, 200.6f + i * 5.2f);
            advance(10);
        }
        lf.up(0, 360.2f, 245.1f);
        advance(200);
        print("swipe");
        assertEquals(0, svc.rejected);
        assertTrue("several live segments", svc.dispatches >= 4);
        assertTrue(svc.log.get(svc.log.size() - 1).startsWith("C."));
        assertEquals(Boolean.TRUE, touchable.get(touchable.size() - 1));
        assertTrue(svc.live.isEmpty());
    }

    @Test
    public void quickTapIsOneDispatch() {
        setUp();
        lf.down(0, 50, 60);
        advance(3);
        lf.up(0, 50, 60);
        advance(100);
        print("tap");
        assertEquals(1, svc.dispatches);
        assertTrue(svc.log.get(0).startsWith("N."));
        assertEquals(0, svc.rejected);
        assertEquals(Boolean.TRUE, touchable.get(touchable.size() - 1));
    }

    @Test
    public void secondFingerRestartsAndLiftKeepsContinuing() {
        setUp();
        lf.down(0, 100, 800);          // joystick thumb
        advance(40);
        lf.move(0, 120, 790);
        advance(20);
        lf.down(1, 900, 700);          // attack button
        advance(40);
        lf.move(0, 140, 780);
        advance(20);
        lf.up(1, 900, 700);            // release attack, keep steering
        advance(20);
        lf.move(0, 160, 770);
        advance(20);
        lf.move(0, 180, 760);
        advance(20);
        lf.up(0, 180, 760);
        advance(200);
        print("two fingers");
        assertEquals(0, svc.rejected);
        assertEquals("one restart when the 2nd finger lands", 1, svc.restarts);
        System.out.println("opened spots: " + svc.opened);
        assertTrue("new finger's spot opened", svc.opened.contains("900,700"));
        assertTrue("held finger's spot opened for its re-press", svc.opened.contains("120,790"));
        assertTrue(svc.live.isEmpty());
        assertEquals(Boolean.TRUE, touchable.get(touchable.size() - 1));
    }

    @Test
    public void typingBurst() {
        setUp();
        float[][] keys = {{100, 1500}, {300, 1500}, {500, 1600}, {700, 1500}, {200, 1700}};
        for (float[] k : keys) {
            lf.down(0, k[0], k[1]);
            advance(45);
            lf.up(0, k[0], k[1]);
            advance(40);
        }
        advance(200);
        print("typing");
        assertEquals(0, svc.rejected);
        assertTrue(svc.live.isEmpty());
    }
}
