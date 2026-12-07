package com.autotap.macro;

import android.accessibilityservice.GestureDescription;
import android.os.SystemClock;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewGroup;
import android.widget.TextView;

import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.Robolectric;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.RuntimeEnvironment;
import org.robolectric.Shadows;
import org.robolectric.android.controller.ActivityController;
import org.robolectric.annotation.Config;
import org.robolectric.shadows.ShadowLooper;

import java.lang.reflect.Field;
import java.lang.reflect.Method;
import java.util.List;

import static org.junit.Assert.*;

@RunWith(RobolectricTestRunner.class)
@Config(sdk = 27, manifest = "AndroidManifest.xml", packageName = "com.autotap.macro")
public class AppTest {

    static void dump(View v, int depth, StringBuilder sb) {
        if (v.getVisibility() != View.VISIBLE) return;
        if (v instanceof TextView) {
            for (int i = 0; i < depth; i++) sb.append("  ");
            sb.append(((TextView) v).getText()).append('\n');
        }
        if (v instanceof ViewGroup) {
            ViewGroup g = (ViewGroup) v;
            for (int i = 0; i < g.getChildCount(); i++) dump(g.getChildAt(i), depth + 1, sb);
        }
    }

    static int clickAll(View v) {
        int n = 0;
        if (v.isClickable() && v.hasOnClickListeners() && !(v instanceof TextView && ((TextView) v).getText().toString().contains("설정 열기"))) {
            v.performClick();
            n++;
        }
        if (v instanceof ViewGroup) {
            ViewGroup g = (ViewGroup) v;
            for (int i = 0; i < g.getChildCount(); i++) n += clickAll(g.getChildAt(i));
        }
        return n;
    }

    @org.junit.Before
    public void reset() throws Exception {
        Field f = TapService.class.getDeclaredField("instance");
        f.setAccessible(true);
        f.set(null, null);
    }

    @Test
    public void mainActivityWithoutService() {
        ActivityController<MainActivity> c = Robolectric.buildActivity(MainActivity.class).setup();
        StringBuilder sb = new StringBuilder();
        dump(c.get().getWindow().getDecorView(), 0, sb);
        System.out.println("=== MAIN (no service) ===\n" + sb);
        assertTrue(sb.toString().contains("접근성 권한이 꺼져 있습니다"));
    }

    @Test
    public void macroRoundTripAndGesture() {
        Macro m = new Macro();
        m.id = "a"; m.name = "테스트"; m.created = 1;
        Macro.Gesture g = new Macro.Gesture();
        g.start = 100;
        Macro.Stroke s = new Macro.Stroke();
        s.offset = 0; s.duration = 300;
        s.xs = new float[]{10, 50, 90}; s.ys = new float[]{100, 100, 100}; s.ts = new long[]{0, 150, 300};
        g.strokes.add(s);
        m.gestures.add(g);
        Macro.saveAll(RuntimeEnvironment.application, java.util.Collections.singletonList(m));
        List<Macro> back = Macro.loadAll(RuntimeEnvironment.application);
        assertEquals(1, back.size());
        assertEquals("테스트", back.get(0).name);
        assertEquals(3, back.get(0).gestures.get(0).strokes.get(0).xs.length);
        GestureDescription gd = Macro.build(back.get(0).gestures.get(0), 2f);
        assertNotNull(gd);
        assertEquals(150, gd.getStroke(0).getDuration());
        assertNotNull(Macro.tap(5, 5, 30));
    }

    private static Object field(Object o, String name) throws Exception {
        Field f = o.getClass().getDeclaredField(name);
        f.setAccessible(true);
        return f.get(o);
    }

    private static MotionEvent ev(long down, long t, int action, float x, float y) {
        return MotionEvent.obtain(down, t, action, x, y, 0);
    }

    @Test
    public void serviceFullFlow() throws Exception {
        TapService svc = Robolectric.setupService(TapService.class);
        Method connected = TapService.class.getDeclaredMethod("onServiceConnected");
        connected.setAccessible(true);
        connected.invoke(svc);
        assertSame(svc, TapService.get());
        assertTrue(svc.isBarShown());

        FloatingBar bar = (FloatingBar) field(svc, "bar");
        View root = (View) field(bar, "root");
        StringBuilder sb = new StringBuilder();
        dump(root, 0, sb);
        System.out.println("=== BAR idle ===\n" + sb);

        // ---- side bar: drag to the left half -> snaps to left edge; tap grip -> folds; tap tab -> unfolds
        android.view.WindowManager.LayoutParams blp = (android.view.WindowManager.LayoutParams) field(bar, "lp");
        System.out.println("bar start x=" + blp.x + " y=" + blp.y + " side=" + field(bar, "side"));
        View grip = ((ViewGroup) field(bar, "bar")).getChildAt(0);
        long d0 = SystemClock.uptimeMillis();
        grip.dispatchTouchEvent(ev(d0, d0, MotionEvent.ACTION_DOWN, 10, 10));
        grip.dispatchTouchEvent(ev(d0, d0 + 20, MotionEvent.ACTION_MOVE, -400, 300));
        grip.dispatchTouchEvent(ev(d0, d0 + 40, MotionEvent.ACTION_UP, -400, 300));
        ShadowLooper.idleMainLooper(1000);
        System.out.println("after drag x=" + blp.x + " y=" + blp.y + " side=" + field(bar, "side"));
        assertEquals(0, field(bar, "side"));
        assertEquals(0, blp.x);
        grip.dispatchTouchEvent(ev(d0, d0 + 100, MotionEvent.ACTION_DOWN, 10, 10));
        grip.dispatchTouchEvent(ev(d0, d0 + 150, MotionEvent.ACTION_UP, 10, 10));
        assertEquals(true, field(bar, "collapsed"));
        View tab = (View) field(bar, "tab");
        tab.dispatchTouchEvent(ev(d0, d0 + 200, MotionEvent.ACTION_DOWN, 5, 5));
        tab.dispatchTouchEvent(ev(d0, d0 + 250, MotionEvent.ACTION_UP, 5, 5));
        assertEquals(false, field(bar, "collapsed"));
        System.out.println("fold/unfold ok, saved side=" + Prefs.sp(svc).getInt(Prefs.BAR_SIDE, -1));

        // ---- record
        svc.onRecord();
        RecordOverlay rec = (RecordOverlay) field(svc, "rec");
        assertNotNull(rec);
        rec.layout(0, 0, 1080, 2340);
        CaptureGrid grid = (CaptureGrid) field(svc, "grid");
        System.out.println("capture tiles: " + grid.tileCount());
        assertTrue(grid.tileCount() >= 12);
        View tile = grid.views().get(0);
        tile.layout(0, 0, 300, 300);
        long t0 = SystemClock.uptimeMillis();
        tile.onTouchEvent(ev(t0, t0, MotionEvent.ACTION_DOWN, 100, 200));
        tile.onTouchEvent(ev(t0, t0 + 80, MotionEvent.ACTION_UP, 100, 200));
        ShadowLooper.idleMainLooper(2000);
        long t1 = SystemClock.uptimeMillis();
        tile.onTouchEvent(ev(t1, t1, MotionEvent.ACTION_DOWN, 200, 800));
        tile.onTouchEvent(ev(t1, t1 + 50, MotionEvent.ACTION_MOVE, 400, 800));
        tile.onTouchEvent(ev(t1, t1 + 100, MotionEvent.ACTION_MOVE, 600, 800));
        tile.onTouchEvent(ev(t1, t1 + 150, MotionEvent.ACTION_UP, 800, 800));
        ShadowLooper.idleMainLooper(2000);
        sb.setLength(0);
        dump(root, 0, sb);
        System.out.println("=== BAR recording ===\n" + sb);
        svc.onStop();
        assertNull(field(svc, "rec"));
        assertFalse(grid.isShown());
        List<Macro> list = Macro.loadAll(svc);
        assertEquals(1, list.size());
        Macro m = list.get(0);
        System.out.println("saved: " + m.name + " gestures=" + m.gestures.size() + " dur=" + m.totalDuration()
                + " stroke2pts=" + m.gestures.get(1).strokes.get(0).xs.length);
        assertEquals(2, m.gestures.size());

        // ---- play (dispatchGesture has no real connection here, so it should stop gracefully)
        svc.onPlay();
        ShadowLooper.idleMainLooper(3000);
        System.out.println("state after play: " + field(svc, "state"));

        // ---- auto click mode
        svc.onToggleMode();
        svc.onAddTarget();
        svc.onAddTarget();
        svc.onRemoveTarget();
        svc.onAutoStart();
        ShadowLooper.idleMainLooper(3000);
        System.out.println("targets saved: " + Prefs.sp(svc).getString(Prefs.TARGETS, "") + " state=" + field(svc, "state"));
        sb.setLength(0);
        dump(root, 0, sb);
        System.out.println("=== BAR auto ===\n" + sb);

        // ---- main activity with service + a macro
        ActivityController<MainActivity> c = Robolectric.buildActivity(MainActivity.class).setup();
        sb.setLength(0);
        dump(c.get().getWindow().getDecorView(), 0, sb);
        System.out.println("=== MAIN (service on) ===\n" + sb);
        Method sw = MainActivity.class.getDeclaredMethod("switchTab", int.class);
        sw.setAccessible(true);
        for (int t = 1; t <= 2; t++) {
            sw.invoke(c.get(), t);
            sb.setLength(0);
            dump(c.get().getWindow().getDecorView(), 0, sb);
            System.out.println("=== MAIN tab " + t + " ===\n" + sb);
        }
        assertTrue(sb.toString().contains("Shizuku"));
        sw.invoke(c.get(), 0);
        int clicked = clickAll(c.get().getWindow().getDecorView());
        System.out.println("clicked " + clicked + " views without crashing");
        ShadowLooper.idleMainLooper(1000);

        svc.onToggleMode();
        svc.hideBar();
        assertFalse(svc.isBarShown());
        svc.showBar();
        svc.onClose();
    }

    @Test
    public void passiveRecordingSkipsForwardingAndMenuTaps() throws Exception {
        TapService svc = Robolectric.setupService(TapService.class);
        Method connected = TapService.class.getDeclaredMethod("onServiceConnected");
        connected.setAccessible(true);
        connected.invoke(svc);
        svc.onRecord();
        Field f = TapService.class.getDeclaredField("sniffing");
        f.setAccessible(true);
        f.set(svc, true);
        long t = SystemClock.uptimeMillis();
        svc.onSniffedGesture(gesture(t + 10, 500, 900));
        svc.onSniffedGesture(gesture(t + 400, 520, 1200));
        assertEquals(0, field(svc, "forwardToken")); // nothing re-injected: the app already got the real touch
        svc.onStop();
        List<Macro> list = Macro.loadAll(svc);
        assertEquals(2, list.get(list.size() - 1).gestures.size());
    }

    private static RecordOverlay.RecGesture gesture(long t, float x, float y) {
        RecordOverlay.RecGesture g = new RecordOverlay.RecGesture();
        g.down = t;
        RecordOverlay.RecStroke s = new RecordOverlay.RecStroke();
        s.start = t;
        s.end = t + 60;
        s.pts.add(new double[]{x, y, t});
        s.pts.add(new double[]{x, y, t + 60});
        g.strokes.add(s);
        return g;
    }

    private static Macro.Gesture tapAt(long start, float x, float y, long dur) {
        Macro.Gesture g = new Macro.Gesture();
        g.start = start;
        Macro.Stroke s = new Macro.Stroke();
        s.duration = dur;
        s.xs = new float[]{x};
        s.ys = new float[]{y};
        s.ts = new long[]{0};
        g.strokes.add(s);
        return g;
    }

    @Test
    public void editingKeepsTheRhythm() {
        Macro m = new Macro();
        m.gestures.add(tapAt(0, 100, 100, 50));      // ends 50
        m.gestures.add(tapAt(2050, 200, 200, 50));   // wait 2000, ends 2100
        m.gestures.add(tapAt(2400, 300, 300, 50));   // wait 300, ends 2450
        m.gestures.add(tapAt(9450, 400, 400, 50));   // wait 7000
        assertEquals(2000, m.waitBefore(1));
        assertEquals(300, m.waitBefore(2));
        assertEquals(7000, m.waitBefore(3));

        m.setWaitBefore(1, 500);
        assertEquals(500, m.waitBefore(1));
        assertEquals(300, m.waitBefore(2));            // later pauses unchanged
        assertEquals(7000, m.waitBefore(3));

        m.removeGesture(2);                            // the mistaken tap
        assertEquals(3, m.gestures.size());
        assertEquals(300, m.waitBefore(2));            // the pause before it is kept

        assertEquals(1, m.compressWaits(400, 250));
        assertEquals(250, m.waitBefore(1));
        assertEquals(300, m.waitBefore(2));
        assertEquals("탭", Macro.kind(m.gestures.get(0), 30));
    }

    @Test
    public void playerWaitsWhileGateIsClosed() throws Exception {
        TapService svc = Robolectric.setupService(TapService.class);
        final boolean[] open = {false};
        final List<String> events = new java.util.ArrayList<>();
        Player p = new Player(svc, new Player.Listener() {
            public void onPlayProgress(int loop, int repeats, int index, int count) {}
            public void onPlayDispatch(Macro.Gesture g, float speed) { events.add("dispatch"); }
            public void onPlayFinished(String message) { events.add("finished"); }
            public void onPlayPaused(boolean paused) { events.add(paused ? "paused" : "resumed"); }
        });
        p.setGate(new Player.Gate() {
            public boolean canRun() { return open[0]; }
        });
        Macro m = new Macro();
        m.gestures.add(tapAt(0, 100, 100, 50));
        p.start(m, 1f, 1, 0);
        ShadowLooper.idleMainLooper(2000);
        assertEquals("[paused]", events.toString());
        open[0] = true;
        ShadowLooper.idleMainLooper(2000);
        System.out.println("gate events: " + events);
        assertEquals("resumed", events.get(1));
        p.stop(null);
    }

    @Test
    public void editorScreen() throws Exception {
        android.content.Context ctx = RuntimeEnvironment.application;
        Macro m = new Macro();
        m.id = "e1"; m.name = "편집 테스트"; m.created = 1;
        m.pkg = "com.kakao.talk"; m.appLabel = "카카오톡";
        m.gestures.add(tapAt(0, 100, 1800, 50));
        m.gestures.add(tapAt(5050, 500, 900, 60));
        m.gestures.add(tapAt(5300, 900, 300, 700));
        List<Macro> list = new java.util.ArrayList<>();
        list.add(m);
        Macro.saveAll(ctx, list);
        android.content.Intent it = new android.content.Intent(ctx, EditorActivity.class).putExtra(EditorActivity.EXTRA_ID, "e1");
        ActivityController<EditorActivity> c = Robolectric.buildActivity(EditorActivity.class, it).setup();
        StringBuilder sb = new StringBuilder();
        dump(c.get().getWindow().getDecorView(), 0, sb);
        System.out.println("=== EDITOR ===\n" + sb);
        assertTrue(sb.toString().contains("카카오톡"));
        assertTrue(sb.toString().contains("대기 5.0초") || sb.toString().contains("대기 5초"));

        Method compress = EditorActivity.class.getDeclaredMethod("snapshot");
        compress.setAccessible(true);
        Macro work = (Macro) field(c.get(), "m");
        compress.invoke(c.get());
        work.compressWaits(3000, 1000);
        Method save = EditorActivity.class.getDeclaredMethod("save");
        save.setAccessible(true);
        save.invoke(c.get());
        Macro back = Macro.loadAll(ctx).get(0);
        assertEquals(1000, back.waitBefore(1));
        assertEquals("com.kakao.talk", back.pkg);
    }

    @Test
    public void thumbRolloverIsOneGestureWithBothKeys() {
        final List<RecordOverlay.RecGesture> got = new java.util.ArrayList<>();
        final int[] cancels = {0};
        TouchAssembler a = new TouchAssembler(new RecordOverlay.Listener() {
            public void onGestureRecorded(RecordOverlay.RecGesture g) { got.add(g); }
            public void onFingerDown(int p, float x, float y) {}
            public void onFingerMove(int p, float x, float y) {}
            public void onFingerUp(int p, float x, float y) {}
            public void onGestureCancelled() { cancels[0]++; }
        });
        // ㅇ (left thumb) then ㅑ (right thumb) before the left lifts
        a.down(0, 300, 1900, 1000);
        a.down(1, 850, 1700, 1060);
        a.up(0, 300, 1900, 1090);
        a.up(1, 850, 1700, 1140);
        assertEquals(1, got.size());
        RecordOverlay.RecGesture g = got.get(0);
        assertEquals(2, g.strokes.size());
        assertEquals(300, g.strokes.get(0).pts.get(0)[0], 0.01);
        assertEquals(850, g.strokes.get(1).pts.get(0)[0], 0.01);
        assertEquals(1, g.strokes.get(0).pts.size()); // no stray point from the other thumb
        // a system cancel keeps what was recorded
        a.down(0, 400, 1900, 2000);
        a.up(0, 400, 1900, 2050);
        a.cancel();
        assertEquals(2, got.size());
        assertEquals(1, cancels[0]);
    }
}
