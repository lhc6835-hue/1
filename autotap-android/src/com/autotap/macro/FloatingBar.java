package com.autotap.macro;

import android.animation.ValueAnimator;
import android.content.Context;
import android.graphics.PixelFormat;
import android.graphics.Point;
import android.graphics.drawable.Drawable;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.text.TextUtils;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewConfiguration;
import android.view.WindowManager;
import android.view.animation.DecelerateInterpolator;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;

/**
 * Vertical side bar that floats over every app. It docks to the left or right
 * screen edge, snaps there after dragging, and folds into a small edge tab.
 */
public class FloatingBar {

    public interface Actions {
        void onRecord();
        void onPlay();
        void onStop();
        void onCancelRecord();
        void onToggleMode();
        void onAddTarget();
        void onRemoveTarget();
        void onAutoStart();
        void onHome();
        void onClose();
    }

    public static final int IDLE = 0, RECORDING = 1, PLAYING = 2, CLICKING = 3;

    private static final int SIDE_LEFT = 0, SIDE_RIGHT = 1;

    private final Context c;
    private final WindowManager wm;
    private final Actions actions;

    private final FrameLayout root;
    private final LinearLayout bar;
    private final FrameLayout tab;
    private final IconView tabIcon;
    private final LinearLayout buttons;
    private final TextView modeChip;
    private final TextView status;
    private final WindowManager.LayoutParams lp;

    private boolean attached;
    private boolean collapsed;
    private int side;
    private int state = IDLE;
    private int mode;
    private ValueAnimator snapAnim;

    public FloatingBar(Context ctx, WindowManager wm, Actions a) {
        this.c = ctx;
        this.wm = wm;
        this.actions = a;

        lp = new WindowManager.LayoutParams(
                WindowManager.LayoutParams.WRAP_CONTENT,
                WindowManager.LayoutParams.WRAP_CONTENT,
                WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY,
                WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE
                        | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN
                        | WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS,
                PixelFormat.TRANSLUCENT);
        lp.gravity = Gravity.TOP | Gravity.LEFT;
        if (Build.VERSION.SDK_INT >= 28) {
            lp.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
        }
        side = Prefs.sp(c).getInt(Prefs.BAR_SIDE, SIDE_RIGHT) == SIDE_LEFT ? SIDE_LEFT : SIDE_RIGHT;
        lp.y = Prefs.sp(c).getInt(Prefs.BAR_Y, screen().y / 4);

        root = new FrameLayout(c);
        root.setClipToPadding(false);

        // ---- expanded vertical bar
        bar = new LinearLayout(c);
        bar.setOrientation(LinearLayout.VERTICAL);
        bar.setGravity(Gravity.CENTER_HORIZONTAL);
        bar.setPadding(dp(5), dp(2), dp(5), dp(8));
        bar.setBackground(Ui.roundStroke(0xF2171A21, dp(28), 0xFF323846, dp(1)));
        bar.setElevation(dp(6));

        IconView grip = new IconView(c, IconView.GRIP);
        grip.setIconColor(Ui.SUB).setIconScale(0.62f);
        grip.setRotation(90);
        bar.addView(grip, new LinearLayout.LayoutParams(dp(44), dp(26)));
        grip.setOnTouchListener(new Drag(new Runnable() {
            @Override
            public void run() {
                setCollapsed(true);
            }
        }));

        modeChip = Ui.text(c, "", 10, Ui.TEXT, true);
        modeChip.setGravity(Gravity.CENTER);
        modeChip.setPadding(0, dp(4), 0, dp(4));
        modeChip.setLineSpacing(0, 0.9f);
        modeChip.setBackground(Ui.ripple(Ui.round(0xFF2B2F3B, dp(10))));
        modeChip.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                actions.onToggleMode();
            }
        });
        LinearLayout.LayoutParams mlp = new LinearLayout.LayoutParams(dp(46), LinearLayout.LayoutParams.WRAP_CONTENT);
        mlp.bottomMargin = dp(4);
        bar.addView(modeChip, mlp);

        buttons = new LinearLayout(c);
        buttons.setOrientation(LinearLayout.VERTICAL);
        buttons.setGravity(Gravity.CENTER_HORIZONTAL);
        bar.addView(buttons);

        status = Ui.text(c, "", 10, Ui.SUB, false);
        status.setGravity(Gravity.CENTER);
        status.setMaxLines(3);
        status.setEllipsize(TextUtils.TruncateAt.END);
        status.setLineSpacing(0, 0.95f);
        LinearLayout.LayoutParams slp = new LinearLayout.LayoutParams(dp(50), LinearLayout.LayoutParams.WRAP_CONTENT);
        slp.topMargin = dp(4);
        bar.addView(status, slp);

        root.addView(bar, new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.WRAP_CONTENT, FrameLayout.LayoutParams.WRAP_CONTENT));

        // ---- collapsed edge tab
        tab = new FrameLayout(c);
        tab.setElevation(dp(4));
        tabIcon = new IconView(c, IconView.TARGET);
        tabIcon.setIconScale(0.62f);
        tab.addView(tabIcon, new FrameLayout.LayoutParams(dp(28), dp(28), Gravity.CENTER));
        tab.setOnTouchListener(new Drag(new Runnable() {
            @Override
            public void run() {
                setCollapsed(false);
            }
        }));
        tab.setVisibility(View.GONE);
        root.addView(tab, new FrameLayout.LayoutParams(dp(30), dp(64)));

        applyPadding();
        render();
    }

    private int dp(float v) {
        return Ui.dp(c, v);
    }

    private Point screen() {
        Point p = new Point();
        wm.getDefaultDisplay().getRealSize(p);
        return p;
    }

    // ------------------------------------------------------------ window

    public boolean isAttached() {
        return attached;
    }

    public void attach() {
        if (attached) return;
        place();
        wm.addView(root, lp);
        attached = true;
    }

    public void detach() {
        if (!attached) return;
        if (snapAnim != null) snapAnim.cancel();
        try {
            wm.removeView(root);
        } catch (RuntimeException ignored) {
        }
        attached = false;
    }

    /** Re-adds the window so it sits above overlays added after it. */
    public void bringToFront() {
        if (!attached) return;
        try {
            wm.removeViewImmediate(root);
        } catch (RuntimeException ignored) {
        }
        wm.addView(root, lp);
    }

    /** Puts the bar flush against its side and keeps it on screen (also after rotation). */
    public void clampPosition() {
        place();
        if (attached) wm.updateViewLayout(root, lp);
    }

    private int[] measure() {
        root.measure(View.MeasureSpec.UNSPECIFIED, View.MeasureSpec.UNSPECIFIED);
        return new int[]{root.getMeasuredWidth(), root.getMeasuredHeight()};
    }

    private void place() {
        Point s = screen();
        int[] wh = measure();
        lp.x = side == SIDE_LEFT ? 0 : s.x - wh[0];
        lp.y = Math.max(0, Math.min(lp.y, s.y - wh[1]));
    }

    private void applyPadding() {
        if (collapsed) {
            root.setPadding(0, dp(4), 0, dp(4));
        } else {
            // a little room for the shadow; the side touching the edge stays tight
            int edge = dp(3), inner = dp(6);
            root.setPadding(side == SIDE_LEFT ? edge : inner, dp(6), side == SIDE_LEFT ? inner : edge, dp(8));
        }
    }

    private void setCollapsed(boolean col) {
        collapsed = col;
        bar.setVisibility(col ? View.GONE : View.VISIBLE);
        tab.setVisibility(col ? View.VISIBLE : View.GONE);
        applyPadding();
        render();
        if (attached) clampPosition();
    }

    private void snapToEdge() {
        Point s = screen();
        int[] wh = measure();
        side = (lp.x + wh[0] / 2) < s.x / 2 ? SIDE_LEFT : SIDE_RIGHT;
        applyPadding();
        wh = measure();
        int targetX = side == SIDE_LEFT ? 0 : s.x - wh[0];
        lp.y = Math.max(0, Math.min(lp.y, s.y - wh[1]));
        Prefs.sp(c).edit().putInt(Prefs.BAR_SIDE, side).putInt(Prefs.BAR_Y, lp.y).apply();
        render();
        if (snapAnim != null) snapAnim.cancel();
        snapAnim = ValueAnimator.ofInt(lp.x, targetX);
        snapAnim.setDuration(180);
        snapAnim.setInterpolator(new DecelerateInterpolator());
        snapAnim.addUpdateListener(new ValueAnimator.AnimatorUpdateListener() {
            @Override
            public void onAnimationUpdate(ValueAnimator va) {
                if (!attached) return;
                lp.x = (Integer) va.getAnimatedValue();
                try {
                    wm.updateViewLayout(root, lp);
                } catch (RuntimeException ignored) {
                }
            }
        });
        snapAnim.start();
    }

    // ------------------------------------------------------------ state

    public void setState(int s) {
        state = s;
        render();
    }

    public void setMode(int m) {
        mode = m;
        render();
    }

    public void setStatus(CharSequence s) {
        status.setText(s);
    }

    private void render() {
        // edge tab: rounded only on the side facing the screen center
        int a = Ui.ACCENT, b = Ui.ACCENT2;
        if (state == RECORDING) { a = Ui.RED; b = 0xFFFF7A59; }
        else if (state == PLAYING || state == CLICKING) { a = Ui.GREEN; b = 0xFF1FB5A8; }
        GradientDrawable tg = new GradientDrawable(GradientDrawable.Orientation.TOP_BOTTOM, new int[]{a, b});
        float r = dp(16);
        tg.setCornerRadii(side == SIDE_LEFT
                ? new float[]{0, 0, r, r, r, r, 0, 0}
                : new float[]{r, r, 0, 0, 0, 0, r, r});
        tab.setBackground(tg);
        tabIcon.setIcon(state == RECORDING ? IconView.REC : (state == IDLE ? IconView.TARGET : IconView.STOP));
        tabIcon.setIconColor(0xFFFFFFFF);

        boolean idle = state == IDLE;
        modeChip.setVisibility(idle ? View.VISIBLE : View.GONE);
        modeChip.setText(mode == 0 ? "매크로\n⇄" : "오토\n클릭 ⇄");
        status.setTextColor(idle ? Ui.SUB : (state == RECORDING ? 0xFFFF8A95 : 0xFF7BE8AE));
        status.setTextSize(idle ? 10 : 11);

        buttons.removeAllViews();
        switch (state) {
            case IDLE:
                if (mode == 0) {
                    addButton(IconView.REC, Ui.RED, Ui.ripple(Ui.oval(0xFF2B2F3B)), 46, new Runnable() {
                        public void run() { actions.onRecord(); }
                    });
                    addButton(IconView.PLAY, 0xFFFFFFFF, Ui.ripple(Ui.gradientOval(Ui.ACCENT, Ui.ACCENT2)), 42, new Runnable() {
                        public void run() { actions.onPlay(); }
                    });
                } else {
                    addButton(IconView.PLUS, 0xFFFFFFFF, Ui.ripple(Ui.oval(0xFF2B2F3B)), 40, new Runnable() {
                        public void run() { actions.onAddTarget(); }
                    });
                    addButton(IconView.MINUS, 0xFFFFFFFF, Ui.ripple(Ui.oval(0xFF2B2F3B)), 40, new Runnable() {
                        public void run() { actions.onRemoveTarget(); }
                    });
                    addButton(IconView.PLAY, 0xFFFFFFFF, Ui.ripple(Ui.gradientOval(Ui.GREEN, 0xFF1FB5A8)), 42, new Runnable() {
                        public void run() { actions.onAutoStart(); }
                    });
                }
                addDivider();
                addButton(IconView.HOME, Ui.SUB, Ui.ripple(Ui.oval(0x00000000)), 36, new Runnable() {
                    public void run() { actions.onHome(); }
                });
                addButton(IconView.CLOSE, Ui.SUB, Ui.ripple(Ui.oval(0x00000000)), 36, new Runnable() {
                    public void run() { actions.onClose(); }
                });
                break;
            case RECORDING:
                addButton(IconView.STOP, 0xFFFFFFFF, Ui.ripple(Ui.oval(Ui.RED)), 46, new Runnable() {
                    public void run() { actions.onStop(); }
                });
                addButton(IconView.CLOSE, Ui.SUB, Ui.ripple(Ui.oval(0xFF2B2F3B)), 38, new Runnable() {
                    public void run() { actions.onCancelRecord(); }
                });
                break;
            default:
                addButton(IconView.STOP, 0xFFFFFFFF, Ui.ripple(Ui.oval(Ui.RED)), 46, new Runnable() {
                    public void run() { actions.onStop(); }
                });
                break;
        }
    }

    private void addButton(int icon, int color, Drawable bg, int sizeDp, final Runnable r) {
        IconView v = new IconView(c, icon);
        v.setIconColor(color);
        v.setBackground(bg);
        v.setClickable(true);
        v.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View view) {
                r.run();
            }
        });
        LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(dp(sizeDp), dp(sizeDp));
        p.topMargin = dp(3);
        p.bottomMargin = dp(3);
        buttons.addView(v, p);
    }

    private void addDivider() {
        View d = new View(c);
        d.setBackgroundColor(0xFF323846);
        LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(dp(24), dp(1));
        p.topMargin = dp(4);
        p.bottomMargin = dp(2);
        buttons.addView(d, p);
    }

    // ------------------------------------------------------------ dragging

    private class Drag implements View.OnTouchListener {
        private final Runnable onTap;
        private float sx, sy;
        private int lx, ly;
        private boolean moved;
        private final int slop = ViewConfiguration.get(c).getScaledTouchSlop();

        Drag(Runnable onTap) {
            this.onTap = onTap;
        }

        @Override
        public boolean onTouch(View v, MotionEvent e) {
            switch (e.getActionMasked()) {
                case MotionEvent.ACTION_DOWN:
                    if (snapAnim != null) snapAnim.cancel();
                    sx = e.getRawX();
                    sy = e.getRawY();
                    lx = lp.x;
                    ly = lp.y;
                    moved = false;
                    v.setPressed(true);
                    return true;
                case MotionEvent.ACTION_MOVE:
                    float dx = e.getRawX() - sx, dy = e.getRawY() - sy;
                    if (!moved && Math.hypot(dx, dy) > slop) moved = true;
                    if (moved && attached) {
                        Point s = screen();
                        int[] wh = measure();
                        lp.x = Math.max(0, Math.min(s.x - wh[0], lx + (int) dx));
                        lp.y = Math.max(0, Math.min(s.y - wh[1], ly + (int) dy));
                        wm.updateViewLayout(root, lp);
                    }
                    return true;
                case MotionEvent.ACTION_UP:
                    v.setPressed(false);
                    if (!moved) onTap.run();
                    else snapToEdge();
                    return true;
                case MotionEvent.ACTION_CANCEL:
                    v.setPressed(false);
                    if (moved) snapToEdge();
                    return true;
            }
            return false;
        }
    }
}
