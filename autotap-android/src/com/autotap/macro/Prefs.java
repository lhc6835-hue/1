package com.autotap.macro;

import android.content.Context;
import android.content.SharedPreferences;
import android.graphics.PointF;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/** All user settings in one place. Every number is stored as an int. */
public final class Prefs {
    private Prefs() {}

    public static final String MACRO_REPEAT = "macro_repeat";       // 0 = infinite
    public static final String MACRO_SPEED = "macro_speed_pct";     // 100 = 1x
    public static final String MACRO_LOOP_DELAY = "macro_loop_delay"; // ms
    public static final String AC_INTERVAL = "ac_interval";         // ms
    public static final String AC_CYCLES = "ac_cycles";             // 0 = infinite
    public static final String AC_PRESS = "ac_press";               // ms
    public static final String SHOW_TOUCHES = "show_touches";
    public static final String ACTIVE_MACRO = "active_macro";
    public static final String TARGETS = "targets";
    public static final String BAR_X = "bar_x";
    public static final String BAR_Y = "bar_y";
    public static final String BAR_SIDE = "bar_side";               // 0 left, 1 right
    public static final String COUNTDOWN = "countdown";             // seconds before play/auto click
    public static final String AUTO_STOP = "auto_stop";             // minutes, 0 = off
    public static final String VOLUME_STOP = "volume_stop";
    public static final String HAPTICS = "haptics";
    public static final String BAR_SIZE = "bar_size";               // percent
    public static final String BAR_ALPHA = "bar_alpha";             // percent
    public static final String LIVE_FORWARD = "live_forward";
    public static final String LIVE_BROKEN = "live_broken";
    public static final String USE_SHIZUKU = "use_shizuku";         // passive recording when available
    public static final String APP_GUARD = "app_guard";             // pause when the macro's app leaves the screen
    public static final String MODE = "mode";                       // 0 macro, 1 auto click

    public static SharedPreferences sp(Context c) {
        return c.getSharedPreferences("autotap", Context.MODE_PRIVATE);
    }

    public static int defaultOf(String key) {
        switch (key) {
            case MACRO_REPEAT: return 0;
            case MACRO_SPEED: return 100;
            case MACRO_LOOP_DELAY: return 300;
            case AC_INTERVAL: return 100;
            case AC_CYCLES: return 0;
            case AC_PRESS: return 30;
            case BAR_SIZE: return 100;
            case BAR_ALPHA: return 100;
            default: return 0;
        }
    }

    public static int getInt(Context c, String key) {
        return sp(c).getInt(key, defaultOf(key));
    }

    public static void putInt(Context c, String key, int v) {
        sp(c).edit().putInt(key, v).apply();
    }

    public static boolean flag(Context c, String key, boolean def) {
        return sp(c).getBoolean(key, def);
    }

    public static boolean showTouches(Context c) {
        return sp(c).getBoolean(SHOW_TOUCHES, true);
    }

    /** Stream touches to the app while recording (instead of after each release). */
    public static boolean liveForward(Context c) {
        SharedPreferences p = sp(c);
        return p.getBoolean(LIVE_FORWARD, true) && !p.getBoolean(LIVE_BROKEN, false);
    }

    public static String activeMacro(Context c) {
        return sp(c).getString(ACTIVE_MACRO, null);
    }

    public static void setActiveMacro(Context c, String id) {
        sp(c).edit().putString(ACTIVE_MACRO, id).apply();
    }

    public static List<PointF> targets(Context c) {
        List<PointF> out = new ArrayList<>();
        String s = sp(c).getString(TARGETS, "");
        if (s == null || s.isEmpty()) return out;
        for (String part : s.split(";")) {
            String[] xy = part.split(",");
            if (xy.length != 2) continue;
            try {
                out.add(new PointF(Float.parseFloat(xy[0]), Float.parseFloat(xy[1])));
            } catch (NumberFormatException ignored) {
            }
        }
        return out;
    }

    public static void setTargets(Context c, List<PointF> pts) {
        StringBuilder sb = new StringBuilder();
        for (PointF p : pts) {
            if (sb.length() > 0) sb.append(';');
            sb.append(String.format(Locale.US, "%.1f,%.1f", p.x, p.y));
        }
        sp(c).edit().putString(TARGETS, sb.toString()).apply();
    }
}
