package com.autotap.macro;

import org.junit.Test;

import java.util.ArrayList;
import java.util.List;

import static org.junit.Assert.*;

/** The raw touchscreen parser used for passive (Shizuku) recording. Plain JVM test. */
public class TouchSnifferTest {

    static final String GETEVENT_P = "add device 1: /dev/input/event4\n"
            + "  name:     \"gpio-keys\"\n"
            + "  events:\n"
            + "    KEY (0001): KEY_VOLUMEDOWN        KEY_VOLUMEUP          KEY_POWER\n"
            + "add device 2: /dev/input/event2\n"
            + "  name:     \"sec_touchscreen\"\n"
            + "  events:\n"
            + "    ABS (0003): ABS_MT_SLOT           : value 0, min 0, max 9, fuzz 0, flat 0, resolution 0\n"
            + "                ABS_MT_TOUCH_MAJOR    : value 0, min 0, max 255, fuzz 0, flat 0, resolution 0\n"
            + "                ABS_MT_POSITION_X     : value 0, min 0, max 4095, fuzz 0, flat 0, resolution 0\n"
            + "                ABS_MT_POSITION_Y     : value 0, min 0, max 4095, fuzz 0, flat 0, resolution 0\n"
            + "                ABS_MT_TRACKING_ID    : value 0, min 0, max 65535, fuzz 0, flat 0, resolution 0\n";

    final List<RecordOverlay.RecGesture> out = new ArrayList<>();
    int downs;

    TouchSniffer.Parser parser(int rotation) {
        TouchSniffer.Device d = TouchSniffer.findTouchscreen(GETEVENT_P);
        TouchSniffer.Geometry g = new TouchSniffer.Geometry();
        if (rotation % 2 == 0) g.set(1024, 2048, rotation);
        else g.set(2048, 1024, rotation);
        return new TouchSniffer.Parser(d, g, new TouchSniffer.Parser.Out() {
            @Override
            public void gesture(RecordOverlay.RecGesture gg) {
                out.add(gg);
            }

            @Override
            public void down(float x, float y) {
                downs++;
            }
        });
    }

    static void abs(TouchSniffer.Parser p, int code, int v, double t) {
        p.event(3, code, v, t);
    }

    static void syn(TouchSniffer.Parser p, double t) {
        p.event(0, 0, 0, t);
    }

    @Test
    public void findsTouchscreen() {
        TouchSniffer.Device d = TouchSniffer.findTouchscreen(GETEVENT_P);
        assertNotNull(d);
        assertEquals("/dev/input/event2", d.path);
        assertEquals(4095, d.maxX);
        assertEquals(4095, d.maxY);
    }

    @Test
    public void typingBurstGivesOneGesturePerKey() {
        TouchSniffer.Parser p = parser(0);
        double t = 1000;
        for (int k = 0; k < 20; k++) {
            abs(p, 0x2f, 0, t);
            abs(p, 0x39, 100 + k, t);
            abs(p, 0x35, 400 + k * 100, t);
            abs(p, 0x36, 3000, t);
            syn(p, t);
            t += 45;
            abs(p, 0x39, -1, t);
            syn(p, t);
            t += 30; // ~13 keys per second
        }
        assertEquals(20, out.size());
        assertEquals(20, downs);
        RecordOverlay.RecGesture g = out.get(3);
        assertEquals(1, g.strokes.size());
        double[] pt = g.strokes.get(0).pts.get(0);
        assertEquals((400 + 300) * 1024.0 / 4096, pt[0], 0.01);
        assertEquals(3000 * 2048.0 / 4096, pt[1], 0.01);
        assertEquals(45, g.strokes.get(0).end - g.strokes.get(0).start);
    }

    @Test
    public void overlappingFingersFormOneGesture() {
        TouchSniffer.Parser p = parser(0);
        abs(p, 0x2f, 0, 0); abs(p, 0x39, 1, 0); abs(p, 0x35, 1000, 0); abs(p, 0x36, 1000, 0); syn(p, 0);
        abs(p, 0x2f, 1, 50); abs(p, 0x39, 2, 50); abs(p, 0x35, 3000, 50); abs(p, 0x36, 3000, 50); syn(p, 50);
        abs(p, 0x2f, 0, 80); abs(p, 0x35, 1200, 80); abs(p, 0x2f, 1, 80); abs(p, 0x35, 2800, 80); syn(p, 80);
        abs(p, 0x2f, 0, 120); abs(p, 0x39, -1, 120); syn(p, 120);
        assertTrue(out.isEmpty());
        abs(p, 0x2f, 1, 200); abs(p, 0x39, -1, 200); syn(p, 200);
        assertEquals(1, out.size());
        RecordOverlay.RecGesture g = out.get(0);
        assertEquals(2, g.strokes.size());
        assertEquals(2, g.strokes.get(0).pts.size());
        assertEquals(120, g.strokes.get(0).end);
        assertEquals(50, g.strokes.get(1).start);
        assertEquals(200, g.strokes.get(1).end);
    }

    @Test
    public void fingerAlreadyDownWhenRecordingStartsIsIgnored() {
        TouchSniffer.Parser p = parser(0);
        abs(p, 0x35, 500, 0); syn(p, 0);            // moving finger we never saw land
        abs(p, 0x39, -1, 30); syn(p, 30);           // ...and its lift
        assertTrue(out.isEmpty());
        abs(p, 0x39, 7, 100); abs(p, 0x35, 2048, 100); abs(p, 0x36, 2048, 100); syn(p, 100);
        abs(p, 0x39, -1, 150); syn(p, 150);
        assertEquals(1, out.size());
    }

    @Test
    public void rotationMapsToScreen() {
        // natural panel point (x=10% , y=25%) on a 1024x2048 panel
        double nx = 0.10 * 1024, ny = 0.25 * 2048;
        int rx = (int) (0.10 * 4096), ry = (int) (0.25 * 4096);
        float[] r0 = parser(0).map(rx, ry);
        assertEquals(nx, r0[0], 0.5);
        assertEquals(ny, r0[1], 0.5);
        float[] r1 = parser(1).map(rx, ry);   // landscape, top of phone on the left
        assertEquals(ny, r1[0], 0.5);
        assertEquals(1024 - nx, r1[1], 0.5);
        float[] r3 = parser(3).map(rx, ry);   // landscape, top of phone on the right
        assertEquals(2048 - ny, r3[0], 0.5);
        assertEquals(nx, r3[1], 0.5);
    }
}
