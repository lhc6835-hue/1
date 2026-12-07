package com.autotap.macro;

import android.accessibilityservice.GestureDescription;
import android.os.Looper;
import android.view.MotionEvent;

import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.annotation.Config;
import org.robolectric.shadows.ShadowLooper;

import java.lang.reflect.InvocationHandler;
import java.lang.reflect.Method;
import java.lang.reflect.Proxy;
import java.util.ArrayList;
import java.util.List;

import static org.junit.Assert.*;

/**
 * Runs our built gestures through the framework's own step generator (the input to the
 * system MotionEventInjector) to check that overlapping fingers stay overlapping.
 */
@RunWith(RobolectricTestRunner.class)
@Config(sdk = 27, manifest = "AndroidManifest.xml", packageName = "com.autotap.macro")
public class InjectorReplayTest {

    static List<String> inject(GestureDescription gd) throws Exception {
        final List<String> out = new ArrayList<>();
        ClassLoader cl = InjectorReplayTest.class.getClassLoader();
        Class<?> injC = Class.forName("com.android.server.accessibility.MotionEventInjector", true, cl);
        Class<?> estC = Class.forName("com.android.server.accessibility.EventStreamTransformation", true, cl);
        Class<?> clientC = Class.forName("android.accessibilityservice.IAccessibilityServiceClient", true, cl);
        Object inj = injC.getConstructor(Looper.class).newInstance(Looper.getMainLooper());
        Object next = Proxy.newProxyInstance(cl, new Class[]{estC}, new InvocationHandler() {
            public Object invoke(Object p, Method m, Object[] a) {
                if (m.getName().equals("onMotionEvent")) {
                    MotionEvent e = (MotionEvent) a[0];
                    StringBuilder sb = new StringBuilder(MotionEvent.actionToString(e.getAction()));
                    for (int i = 0; i < e.getPointerCount(); i++) {
                        sb.append(" p").append(e.getPointerId(i)).append("(")
                          .append((int) e.getX(i)).append(",").append((int) e.getY(i)).append(")");
                    }
                    out.add(sb.toString());
                }
                return null;
            }
        });
        Object client = Proxy.newProxyInstance(cl, new Class[]{clientC}, new InvocationHandler() {
            public Object invoke(Object p, Method m, Object[] a) {
                return null;
            }
        });
        injC.getMethod("setNext", estC).invoke(inj, next);
        Class<?> genC = Class.forName("android.accessibilityservice.GestureDescription$MotionEventGenerator", true, cl);
        Object steps = genC.getMethod("getGestureStepsFromGestureDescription", GestureDescription.class, int.class)
                .invoke(null, gd, 16);
        for (Object st : (List<?>) steps) {
            StringBuilder sb = new StringBuilder("  step t=" + f(st, "timeSinceGestureStart"));
            Object[] tps = (Object[]) f(st, "touchPoints");
            int n = (Integer) f(st, "numTouchPoints");
            for (int i = 0; i < n; i++) {
                Object tp = tps[i];
                sb.append(" [s").append(f(tp, "mStrokeId")).append(" ").append(f(tp, "mX")).append(",").append(f(tp, "mY"))
                  .append(((Boolean) f(tp, "mIsStartOfPath")) ? " START" : "")
                  .append(((Boolean) f(tp, "mIsEndOfPath")) ? " END" : "").append("]");
            }
            System.out.println(sb);
        }
        int maxPointers = 0;
        for (Object st : (List<?>) steps) maxPointers = Math.max(maxPointers, (Integer) f(st, "numTouchPoints"));
        out.add("maxPointers=" + maxPointers);
        out.add("steps=" + ((List<?>) steps).size());
        return out;
    }

    static Object f(Object o, String name) throws Exception {
        java.lang.reflect.Field fl = o.getClass().getDeclaredField(name);
        fl.setAccessible(true);
        return fl.get(o);
    }

    static Macro.Stroke tap(long offset, long dur, float x, float y) {
        Macro.Stroke s = new Macro.Stroke();
        s.offset = offset;
        s.duration = dur;
        s.xs = new float[]{x};
        s.ys = new float[]{y};
        s.ts = new long[]{0};
        return s;
    }

    @Test
    public void overlappingThumbTyping() throws Exception {
        // left thumb on ㅇ, right thumb on ㅑ before the left one lifts
        Macro.Gesture g = new Macro.Gesture();
        g.strokes.add(tap(0, 90, 300, 1900));
        g.strokes.add(tap(60, 80, 850, 1700));
        List<String> ev = inject(Macro.build(g, 1f));
        System.out.println("overlap: " + ev);
        assertEquals("both thumbs are down together, as recorded", "maxPointers=2", ev.get(0));
        // second gesture: the later finger lifts first
        Macro.Gesture g2 = new Macro.Gesture();
        g2.strokes.add(tap(0, 150, 400, 1900));
        g2.strokes.add(tap(50, 40, 700, 2100));
        System.out.println("overlap2: " + inject(Macro.build(g2, 1f)));
    }
}
