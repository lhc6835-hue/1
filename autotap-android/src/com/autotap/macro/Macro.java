package com.autotap.macro;

import android.accessibilityservice.GestureDescription;
import android.content.Context;
import android.graphics.Path;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;

/**
 * A recorded macro: an ordered list of gestures. Each gesture is one "touch session"
 * (first finger down .. last finger up) and may contain several fingers (strokes).
 */
public class Macro {
    public String id;
    public String name;
    public long created;
    /** Playback options, per macro. repeat 0 = endless, speed in percent, loopDelay in ms. */
    public int repeat = 0;
    public int speed = 100;
    public int loopDelay = 300;
    /** App the macro was recorded in (null = any app), and its name for display. */
    public String pkg;
    public String appLabel;
    public final List<Gesture> gestures = new ArrayList<>();

    /** Deep copy with a new id (used by "duplicate"). */
    public Macro copy(String newId, String newName) {
        try {
            Macro m = fromJson(toJson());
            m.id = newId;
            m.name = newName;
            m.created = System.currentTimeMillis();
            return m;
        } catch (JSONException e) {
            return null;
        }
    }

    public static class Gesture {
        /** ms from the start of recording to the first finger down. */
        public long start;
        public final List<Stroke> strokes = new ArrayList<>();

        public long duration() {
            long d = 0;
            for (Stroke s : strokes) d = Math.max(d, s.offset + s.duration);
            return d;
        }
    }

    public static class Stroke {
        /** ms from gesture start to this finger down. */
        public long offset;
        public long duration;
        public float[] xs;
        public float[] ys;
        /** ms from this stroke's own start, one per point. */
        public long[] ts;
    }

    public long totalDuration() {
        if (gestures.isEmpty()) return 0;
        Gesture first = gestures.get(0);
        Gesture last = gestures.get(gestures.size() - 1);
        return last.start + last.duration() - first.start;
    }

    // ---------------------------------------------------------------- editing

    private static long end(Gesture g) {
        return g.start + g.duration();
    }

    /** Pause between the end of gesture i-1 and the start of gesture i. */
    public long waitBefore(int i) {
        if (i <= 0 || i >= gestures.size()) return 0;
        return Math.max(0, gestures.get(i).start - end(gestures.get(i - 1)));
    }

    /** Changes the pause before gesture i; everything after it moves along. */
    public void setWaitBefore(int i, long w) {
        if (i <= 0 || i >= gestures.size()) return;
        long delta = end(gestures.get(i - 1)) + Math.max(0, w) - gestures.get(i).start;
        for (int j = i; j < gestures.size(); j++) gestures.get(j).start += delta;
    }

    /** Removes gesture i. The pause that came before it is kept before the next one. */
    public void removeGesture(int i) {
        if (i < 0 || i >= gestures.size()) return;
        if (i > 0 && i < gestures.size() - 1) {
            long w = waitBefore(i);
            long delta = end(gestures.get(i - 1)) + w - gestures.get(i + 1).start;
            for (int j = i + 1; j < gestures.size(); j++) gestures.get(j).start += delta;
        }
        gestures.remove(i);
    }

    /** Shortens every pause longer than {@code over} ms to {@code to} ms. Returns how many changed. */
    public int compressWaits(long over, long to) {
        int n = 0;
        for (int i = 1; i < gestures.size(); i++) {
            if (waitBefore(i) > over) {
                setWaitBefore(i, to);
                n++;
            }
        }
        return n;
    }

    /** Short Korean description: 탭 / 길게 누르기 / 스와이프 / N손가락. */
    public static String kind(Gesture g, float slopPx) {
        if (g.strokes.size() > 1) return g.strokes.size() + "손가락";
        if (g.strokes.isEmpty()) return "동작";
        Stroke s = g.strokes.get(0);
        float max = 0;
        for (int i = 1; i < s.xs.length; i++) {
            max = Math.max(max, (float) Math.hypot(s.xs[i] - s.xs[0], s.ys[i] - s.ys[0]));
        }
        if (max > slopPx) return "스와이프";
        return s.duration >= 500 ? "길게 누르기" : "탭";
    }

    // ---------------------------------------------------------------- gestures

    static final long MIN_FAST_PRESS_MS = 16;

    /** Turns a recorded gesture into something the accessibility service can inject. */
    public static GestureDescription build(Gesture g, float speed) {
        if (speed <= 0) speed = 1f;
        GestureDescription.Builder b = new GestureDescription.Builder();
        int maxStrokes = GestureDescription.getMaxStrokeCount();
        long maxDur = GestureDescription.getMaxGestureDuration();
        int added = 0;
        for (Stroke s : g.strokes) {
            if (added >= maxStrokes) break;
            if (s.xs == null || s.xs.length == 0) continue;
            Path p = new Path();
            p.moveTo(Math.max(0, s.xs[0]), Math.max(0, s.ys[0]));
            if (s.xs.length == 1) {
                p.lineTo(Math.max(0, s.xs[0]), Math.max(0, s.ys[0]));
            } else {
                for (int i = 1; i < s.xs.length; i++) {
                    p.lineTo(Math.max(0, s.xs[i]), Math.max(0, s.ys[i]));
                }
            }
            long off = (long) (s.offset / speed);
            long dur = Math.max(1, (long) (s.duration / speed));
            // when sped up, keep presses long enough for the app to notice them (about one frame)
            if (speed > 1f) dur = Math.max(dur, Math.min(s.duration, MIN_FAST_PRESS_MS));
            if (off >= maxDur - 1) continue;
            if (off + dur > maxDur) dur = maxDur - off;
            b.addStroke(new GestureDescription.StrokeDescription(p, off, dur));
            added++;
        }
        return added == 0 ? null : b.build();
    }

    public static GestureDescription tap(float x, float y, long pressMs) {
        Path p = new Path();
        p.moveTo(Math.max(0, x), Math.max(0, y));
        p.lineTo(Math.max(0, x), Math.max(0, y));
        return new GestureDescription.Builder()
                .addStroke(new GestureDescription.StrokeDescription(p, 0, Math.max(1, pressMs)))
                .build();
    }

    public static Gesture tapGesture(float x, float y, long pressMs) {
        Gesture g = new Gesture();
        Stroke s = new Stroke();
        s.duration = pressMs;
        s.xs = new float[]{x};
        s.ys = new float[]{y};
        s.ts = new long[]{0};
        g.strokes.add(s);
        return g;
    }

    // ---------------------------------------------------------------- json

    JSONObject toJson() throws JSONException {
        JSONObject o = new JSONObject();
        o.put("id", id);
        o.put("name", name);
        o.put("created", created);
        o.put("rp", repeat);
        o.put("sp", speed);
        o.put("ld", loopDelay);
        if (pkg != null) o.put("pk", pkg);
        if (appLabel != null) o.put("pl", appLabel);
        JSONArray ga = new JSONArray();
        for (Gesture g : gestures) {
            JSONObject go = new JSONObject();
            go.put("t", g.start);
            JSONArray sa = new JSONArray();
            for (Stroke s : g.strokes) {
                JSONObject so = new JSONObject();
                so.put("o", s.offset);
                so.put("d", s.duration);
                JSONArray pts = new JSONArray();
                for (int i = 0; i < s.xs.length; i++) {
                    pts.put(Math.round(s.xs[i] * 10) / 10.0);
                    pts.put(Math.round(s.ys[i] * 10) / 10.0);
                    pts.put(s.ts[i]);
                }
                so.put("p", pts);
                sa.put(so);
            }
            go.put("s", sa);
            ga.put(go);
        }
        o.put("g", ga);
        return o;
    }

    static Macro fromJson(JSONObject o) throws JSONException {
        Macro m = new Macro();
        m.id = o.getString("id");
        m.name = o.optString("name", "매크로");
        m.created = o.optLong("created", 0);
        m.repeat = o.optInt("rp", 0);
        m.speed = o.optInt("sp", 100);
        m.loopDelay = o.optInt("ld", 300);
        m.pkg = o.has("pk") ? o.getString("pk") : null;
        m.appLabel = o.has("pl") ? o.getString("pl") : null;
        JSONArray ga = o.getJSONArray("g");
        for (int i = 0; i < ga.length(); i++) {
            JSONObject go = ga.getJSONObject(i);
            Gesture g = new Gesture();
            g.start = go.getLong("t");
            JSONArray sa = go.getJSONArray("s");
            for (int j = 0; j < sa.length(); j++) {
                JSONObject so = sa.getJSONObject(j);
                Stroke s = new Stroke();
                s.offset = so.getLong("o");
                s.duration = so.getLong("d");
                JSONArray pts = so.getJSONArray("p");
                int n = pts.length() / 3;
                s.xs = new float[n];
                s.ys = new float[n];
                s.ts = new long[n];
                for (int k = 0; k < n; k++) {
                    s.xs[k] = (float) pts.getDouble(k * 3);
                    s.ys[k] = (float) pts.getDouble(k * 3 + 1);
                    s.ts[k] = pts.getLong(k * 3 + 2);
                }
                g.strokes.add(s);
            }
            m.gestures.add(g);
        }
        return m;
    }

    // ---------------------------------------------------------------- storage

    private static File file(Context c) {
        return new File(c.getFilesDir(), "macros.json");
    }

    public static synchronized List<Macro> loadAll(Context c) {
        List<Macro> out = new ArrayList<>();
        File f = file(c);
        if (!f.exists()) return out;
        try {
            FileInputStream in = new FileInputStream(f);
            ByteArrayOutputStream bos = new ByteArrayOutputStream();
            byte[] buf = new byte[8192];
            int r;
            while ((r = in.read(buf)) > 0) bos.write(buf, 0, r);
            in.close();
            JSONArray arr = new JSONArray(new String(bos.toByteArray(), StandardCharsets.UTF_8));
            for (int i = 0; i < arr.length(); i++) {
                try {
                    out.add(fromJson(arr.getJSONObject(i)));
                } catch (JSONException ignored) {
                }
            }
        } catch (Exception ignored) {
        }
        return out;
    }

    public static synchronized void saveAll(Context c, List<Macro> list) {
        try {
            JSONArray arr = new JSONArray();
            for (Macro m : list) arr.put(m.toJson());
            File tmp = new File(c.getFilesDir(), "macros.json.tmp");
            FileOutputStream out = new FileOutputStream(tmp);
            out.write(arr.toString().getBytes(StandardCharsets.UTF_8));
            out.getFD().sync();
            out.close();
            //noinspection ResultOfMethodCallIgnored
            tmp.renameTo(file(c));
        } catch (Exception ignored) {
        }
    }

    public static Macro findActive(Context c, List<Macro> list) {
        if (list.isEmpty()) return null;
        String id = Prefs.activeMacro(c);
        if (id != null) {
            for (Macro m : list) if (id.equals(m.id)) return m;
        }
        return list.get(list.size() - 1);
    }
}
