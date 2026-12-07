package com.autotap.macro;

import android.os.Build;
import android.os.Handler;
import android.os.ParcelFileDescriptor;
import android.os.SystemClock;

import java.io.BufferedReader;
import java.io.DataInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import moe.shizuku.server.IRemoteProcess;

/**
 * Passive recorder: reads the raw touchscreen (/dev/input/eventN) through Shizuku.
 * Nothing is placed over the screen, so the app underneath receives the finger
 * exactly as it would without recording: typing and fast play feel identical.
 */
public class TouchSniffer {

    public interface Callback {
        /** Main thread. A complete gesture (all fingers lifted), screen coordinates, uptime ms. */
        void onSniffedGesture(RecordOverlay.RecGesture g);

        /** Main thread. A finger landed (for the on-screen ripple). */
        void onSniffedDown(float x, float y);

        /** Main thread. Reading failed; recording should fall back to the overlay. */
        void onSniffError(String message);
    }

    /** Current screen geometry, updated from the main thread. */
    public static class Geometry {
        volatile int natW, natH, rotation;

        public void set(int screenW, int screenH, int rotation) {
            this.rotation = rotation;
            if (rotation == 1 || rotation == 3) {
                natW = screenH;
                natH = screenW;
            } else {
                natW = screenW;
                natH = screenH;
            }
        }
    }

    public static class Device {
        public String path;
        public String name = "";
        public int minX, maxX = -1, minY, maxY = -1;
    }

    private static final Pattern RANGE = Pattern.compile("min (-?\\d+), max (-?\\d+)");

    /** Picks the touchscreen out of `getevent -lp` output. */
    public static Device findTouchscreen(String text) {
        Device best = null, cur = null;
        for (String raw : text.split("\n")) {
            String line = raw.trim();
            if (line.startsWith("add device")) {
                int i = line.indexOf("/dev/");
                cur = new Device();
                cur.path = i >= 0 ? line.substring(i).trim() : null;
                continue;
            }
            if (cur == null) continue;
            if (line.startsWith("name:")) {
                cur.name = line.substring(5).trim().replace("\"", "");
            }
            boolean isX = line.contains("ABS_MT_POSITION_X"), isY = line.contains("ABS_MT_POSITION_Y");
            if (!isX && !isY) continue;
            Matcher m = RANGE.matcher(line);
            if (!m.find()) continue;
            int mn = Integer.parseInt(m.group(1)), mx = Integer.parseInt(m.group(2));
            if (isX) {
                cur.minX = mn;
                cur.maxX = mx;
            } else {
                cur.minY = mn;
                cur.maxY = mx;
            }
            if (cur.path != null && cur.maxX > cur.minX && cur.maxY > cur.minY) {
                boolean touchy = cur.name.toLowerCase().contains("touch") || cur.name.toLowerCase().contains("_ts");
                boolean pen = cur.name.toLowerCase().contains("pen") || cur.name.toLowerCase().contains("stylus");
                if (best == null || (touchy && !pen)) best = cur;
            }
        }
        return best;
    }

    // ================================================================ event parser

    /**
     * Turns multi-touch protocol B events into gestures. Pure Java so it can be unit tested.
     * Times are in uptime milliseconds.
     */
    public static class Parser {
        public interface Out {
            void gesture(RecordOverlay.RecGesture g);

            void down(float x, float y);
        }

        static final int EV_SYN = 0, EV_ABS = 3, SYN_REPORT = 0, SYN_DROPPED = 3;
        static final int ABS_MT_SLOT = 0x2f, ABS_MT_POSITION_X = 0x35, ABS_MT_POSITION_Y = 0x36,
                ABS_MT_TRACKING_ID = 0x39;
        static final int SLOTS = 16, MAX_FINGERS = 10;

        private final Device dev;
        private final Geometry geo;
        private final Out out;

        private int slot;
        private final int[] tid = new int[SLOTS];
        private final int[] rx = new int[SLOTS], ry = new int[SLOTS];
        private final boolean[] dirty = new boolean[SLOTS];
        private final RecordOverlay.RecStroke[] active = new RecordOverlay.RecStroke[SLOTS];
        private RecordOverlay.RecGesture current;
        private boolean dropping;

        public Parser(Device dev, Geometry geo, Out out) {
            this.dev = dev;
            this.geo = geo;
            this.out = out;
            for (int i = 0; i < SLOTS; i++) tid[i] = -1;
        }

        public void event(int type, int code, int value, double t) {
            if (type == EV_ABS) {
                switch (code) {
                    case ABS_MT_SLOT:
                        slot = value >= 0 && value < SLOTS ? value : -1;
                        break;
                    case ABS_MT_TRACKING_ID:
                        if (slot >= 0) {
                            if (tid[slot] >= 0 && value >= 0 && value != tid[slot]) {
                                lift(slot, t); // new finger in the same slot without a lift in between
                            }
                            tid[slot] = value;
                            dirty[slot] = true;
                        }
                        break;
                    case ABS_MT_POSITION_X:
                        if (slot >= 0) {
                            rx[slot] = value;
                            dirty[slot] = true;
                        }
                        break;
                    case ABS_MT_POSITION_Y:
                        if (slot >= 0) {
                            ry[slot] = value;
                            dirty[slot] = true;
                        }
                        break;
                }
            } else if (type == EV_SYN) {
                if (code == SYN_DROPPED) {
                    dropping = true;
                } else if (code == SYN_REPORT) {
                    if (dropping) {
                        dropping = false; // state is unreliable for one frame; just resync
                    }
                    frame(t);
                }
            }
        }

        private void frame(double t) {
            for (int s = 0; s < SLOTS; s++) {
                if (!dirty[s]) continue;
                dirty[s] = false;
                if (tid[s] < 0) {
                    if (active[s] != null) lift(s, t);
                } else if (active[s] == null) {
                    press(s, t);
                } else {
                    float[] p = map(rx[s], ry[s]);
                    RecordOverlay.RecStroke st = active[s];
                    double[] last = st.pts.get(st.pts.size() - 1);
                    if (Math.abs(last[0] - p[0]) >= 0.5 || Math.abs(last[1] - p[1]) >= 0.5) {
                        st.pts.add(new double[]{p[0], p[1], Math.max(t, last[2])});
                    }
                }
            }
            finishIfIdle();
        }

        private void press(int s, double t) {
            if (current == null) {
                current = new RecordOverlay.RecGesture();
                current.down = (long) t;
            }
            if (current.strokes.size() >= MAX_FINGERS) return;
            float[] p = map(rx[s], ry[s]);
            RecordOverlay.RecStroke st = new RecordOverlay.RecStroke();
            st.pointerId = s;
            st.start = (long) t;
            st.pts.add(new double[]{p[0], p[1], t});
            current.strokes.add(st);
            active[s] = st;
            out.down(p[0], p[1]);
        }

        private void lift(int s, double t) {
            RecordOverlay.RecStroke st = active[s];
            active[s] = null;
            if (st == null) return;
            double[] last = st.pts.get(st.pts.size() - 1);
            st.end = (long) Math.max(t, last[2]);
        }

        private void finishIfIdle() {
            if (current == null) return;
            for (int s = 0; s < SLOTS; s++) if (active[s] != null) return;
            RecordOverlay.RecGesture g = current;
            current = null;
            if (!g.strokes.isEmpty()) out.gesture(g);
        }

        float[] map(int x, int y) {
            float nx = (x - dev.minX) * (float) geo.natW / (dev.maxX - dev.minX + 1);
            float ny = (y - dev.minY) * (float) geo.natH / (dev.maxY - dev.minY + 1);
            switch (geo.rotation) {
                case 1:
                    return new float[]{ny, geo.natW - nx};
                case 2:
                    return new float[]{geo.natW - nx, geo.natH - ny};
                case 3:
                    return new float[]{geo.natH - ny, nx};
                default:
                    return new float[]{nx, ny};
            }
        }
    }

    // ================================================================ reader

    private final Handler main;
    private final Callback cb;
    private final Geometry geo;
    private volatile int gen; // bumped on every start/stop so an old reader thread goes quiet
    private volatile IRemoteProcess proc;
    private Thread thread;

    public TouchSniffer(Handler main, Geometry geo, Callback cb) {
        this.main = main;
        this.geo = geo;
        this.cb = cb;
    }

    public void start() {
        stop();
        final int my = gen;
        thread = new Thread(new Runnable() {
            @Override
            public void run() {
                loop(my);
            }
        }, "touch-sniffer");
        thread.setDaemon(true);
        thread.start();
    }

    public void stop() {
        gen++;
        IRemoteProcess p = proc;
        proc = null;
        if (p != null) {
            try {
                p.destroy();
            } catch (Exception ignored) {
            }
        }
        if (thread != null) thread.interrupt();
        thread = null;
    }

    private void fail(final int my, final String msg) {
        if (my != gen) return;
        main.post(new Runnable() {
            @Override
            public void run() {
                if (my == gen) cb.onSniffError(msg);
            }
        });
    }

    private void loop(final int my) {
        Device dev;
        try {
            dev = findTouchscreen(readAll(Shz.exec("/system/bin/getevent", "-lp")));
        } catch (Exception e) {
            fail(my, "Shizuku 연결이 끊겼습니다");
            return;
        }
        if (dev == null) {
            fail(my, "터치스크린을 찾지 못했습니다");
            return;
        }
        InputStream in = null;
        try {
            IRemoteProcess p = Shz.exec("/system/bin/cat", dev.path);
            proc = p;
            if (my != gen) {
                p.destroy();
                return;
            }
            in = new ParcelFileDescriptor.AutoCloseInputStream(p.getInputStream());
            read(my, new DataInputStream(in), dev);
        } catch (Exception e) {
            fail(my, "터치 입력을 읽지 못했습니다");
        } finally {
            if (in != null) {
                try {
                    in.close();
                } catch (IOException ignored) {
                }
            }
        }
    }

    private void read(final int my, DataInputStream in, Device dev) throws IOException {
        final boolean wide = Build.SUPPORTED_64_BIT_ABIS != null && Build.SUPPORTED_64_BIT_ABIS.length > 0;
        final int size = wide ? 24 : 16;
        final byte[] b = new byte[size];
        Parser parser = new Parser(dev, geo, new Parser.Out() {
            @Override
            public void gesture(final RecordOverlay.RecGesture g) {
                main.post(new Runnable() {
                    @Override
                    public void run() {
                        if (my == gen) cb.onSniffedGesture(g);
                    }
                });
            }

            @Override
            public void down(final float x, final float y) {
                main.post(new Runnable() {
                    @Override
                    public void run() {
                        if (my == gen) cb.onSniffedDown(x, y);
                    }
                });
            }
        });
        // Kernel timestamps use their own clock; translate them to uptime using the smallest
        // observed delay between the event time and the moment we received it.
        double offset = Double.MAX_VALUE;
        while (my == gen) {
            in.readFully(b);
            long sec, usec;
            int o;
            if (wide) {
                sec = le64(b, 0);
                usec = le64(b, 8);
                o = 16;
            } else {
                sec = le32(b, 0) & 0xFFFFFFFFL;
                usec = le32(b, 4) & 0xFFFFFFFFL;
                o = 8;
            }
            int type = (b[o] & 0xFF) | (b[o + 1] & 0xFF) << 8;
            int code = (b[o + 2] & 0xFF) | (b[o + 3] & 0xFF) << 8;
            int value = le32(b, o + 4);
            double kt = sec * 1000.0 + usec / 1000.0;
            double d = SystemClock.uptimeMillis() - kt;
            if (d < offset) offset = d;
            parser.event(type, code, value, kt + offset);
        }
    }

    private static long le64(byte[] b, int o) {
        return (le32(b, o) & 0xFFFFFFFFL) | ((long) le32(b, o + 4) << 32);
    }

    private static int le32(byte[] b, int o) {
        return (b[o] & 0xFF) | (b[o + 1] & 0xFF) << 8 | (b[o + 2] & 0xFF) << 16 | (b[o + 3] & 0xFF) << 24;
    }

    private static String readAll(final IRemoteProcess p) throws Exception {
        InputStream in = new ParcelFileDescriptor.AutoCloseInputStream(p.getInputStream());
        // getevent -p exits by itself; this is only a safety net
        Thread killer = new Thread(new Runnable() {
            @Override
            public void run() {
                try {
                    Thread.sleep(4000);
                    p.destroy();
                } catch (Exception ignored) {
                }
            }
        });
        killer.setDaemon(true);
        killer.start();
        StringBuilder sb = new StringBuilder();
        BufferedReader r = new BufferedReader(new InputStreamReader(in));
        try {
            String line;
            while ((line = r.readLine()) != null) sb.append(line).append('\n');
        } finally {
            r.close();
            killer.interrupt();
        }
        return sb.toString();
    }
}
