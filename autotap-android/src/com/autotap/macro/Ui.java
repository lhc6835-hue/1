package com.autotap.macro;

import android.content.Context;
import android.content.res.ColorStateList;
import android.graphics.Typeface;
import android.graphics.drawable.Drawable;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.RippleDrawable;
import android.util.TypedValue;
import android.widget.TextView;

/** Shared colors and small drawable/text helpers (no XML layouts are used). */
public final class Ui {
    private Ui() {}

    // flat, neutral palette with a single accent
    public static final int BG = 0xFF111214;
    public static final int CARD = 0xFF1C1D20;
    public static final int CARD2 = 0xFF26272B;
    public static final int STROKE = 0xFF2E2F34;
    public static final int TEXT = 0xFFECECEE;
    public static final int SUB = 0xFF8D8F96;
    public static final int ACCENT = 0xFF4C8DFF;
    public static final int ACCENT2 = 0xFF4C8DFF;
    public static final int RED = 0xFFF2484B;
    public static final int GREEN = 0xFF34C77B;
    public static final int AMBER = 0xFFF5A623;

    public static int dp(Context c, float v) {
        return Math.round(v * c.getResources().getDisplayMetrics().density);
    }

    public static GradientDrawable round(int color, float radiusPx) {
        GradientDrawable g = new GradientDrawable();
        g.setColor(color);
        g.setCornerRadius(radiusPx);
        return g;
    }

    public static GradientDrawable roundStroke(int color, float radiusPx, int strokeColor, int strokePx) {
        GradientDrawable g = round(color, radiusPx);
        g.setStroke(strokePx, strokeColor);
        return g;
    }

    public static GradientDrawable oval(int color) {
        GradientDrawable g = new GradientDrawable();
        g.setShape(GradientDrawable.OVAL);
        g.setColor(color);
        return g;
    }

    public static GradientDrawable gradient(int c1, int c2, float radiusPx) {
        GradientDrawable g = new GradientDrawable(GradientDrawable.Orientation.TL_BR, new int[]{c1, c2});
        g.setCornerRadius(radiusPx);
        return g;
    }

    public static GradientDrawable gradientOval(int c1, int c2) {
        GradientDrawable g = new GradientDrawable(GradientDrawable.Orientation.TL_BR, new int[]{c1, c2});
        g.setShape(GradientDrawable.OVAL);
        return g;
    }

    /** Wraps a background so it shows a touch ripple. */
    public static Drawable ripple(Drawable content) {
        return new RippleDrawable(ColorStateList.valueOf(0x40FFFFFF), content, null);
    }

    public static TextView text(Context c, CharSequence s, float sp, int color, boolean bold) {
        TextView t = new TextView(c);
        t.setText(s);
        t.setTextSize(TypedValue.COMPLEX_UNIT_SP, sp);
        t.setTextColor(color);
        if (bold) t.setTypeface(Typeface.create("sans-serif-medium", Typeface.BOLD));
        t.setIncludeFontPadding(true);
        return t;
    }

    public static String formatMs(long ms) {
        if (ms < 1000) return ms + "ms";
        if (ms % 1000 == 0) return (ms / 1000) + "초";
        return String.format(java.util.Locale.US, "%.1f초", ms / 1000f);
    }

    public static String formatTimes(int n) {
        return n <= 0 ? "무한" : n + "회";
    }

    public static String formatClock(long ms) {
        long s = ms / 1000;
        return String.format(java.util.Locale.US, "%d:%02d", s / 60, s % 60);
    }
}
