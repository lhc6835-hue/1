package com.autotap.macro;

import android.content.Context;
import android.graphics.PixelFormat;
import android.graphics.Point;
import android.os.Build;
import android.text.TextUtils;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewConfiguration;
import android.view.WindowManager;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;

/** The draggable floating control bar that lives on top of every app. */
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

    private final Context c;
    private final WindowManager wm;
    private final Actions actions;

    private final FrameLayout root;
    private final LinearLayout bar;
    private final FrameLayout bubble;
    private final IconView bubbleIcon;
    private final LinearLayout buttons;
    private final TextView modeChip;
    private final TextView status;
    private final WindowManager.LayoutParams lp;

    private boolean attached;
    private boolean collapsed;
    private int state = IDLE;
    private int mode;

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
        Point s = screen();
        lp.x = Prefs.sp(c).getInt(Prefs.BAR_X, dp(10));
        lp.y = Prefs.sp(c).getInt(Prefs.BAR_Y, s.y / 4);

        root = new FrameLayout(c);
        root.setPadding(dp(6), dp(6), dp(6), dp(8));
        root.setClipToPadding(false);

        // ---- expanded bar
        bar = new LinearLayout(c);
        bar.setOrientation(LinearLayout.HORIZONTAL);
        bar.setGravity(Gravity.CENTER_VERTICAL);
        bar.setPadding(dp(4), dp(5), dp(6), dp(5));
        bar.setBackground(Ui.roundStroke(0xF2171A21, dp(30), 0xFF323846, dp(1)));
        bar.setElevation(dp(6));

        IconView grip = new IconView(c, IconView.GRIP);
        grip.setIconColor(Ui.SUB).setIconScale(0.62f);
        bar.addView(grip, new LinearLayout.LayoutParams(dp(26), dp(44)));
        grip.setOnTouchListener(new Drag(new Runnable() {
            @Override
            public void run() {
                setCollapsed(true);
            }
        }));

        LinearLayout info = new LinearLayout(c);
        info.setOrientation(LinearLayout.VERTICAL);
        info.setPadding(dp(2), 0, dp(8), 0);
        modeChip = Ui.text(c, "", 11, Ui.TEXT, true);
        modeChip.setPadding(dp(9), dp(3), dp(9), dp(3));
        modeChip.setBackground(Ui.ripple(Ui.round(0xFF2B2F3B, dp(12))));
        modeChip.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                actions.onToggleMode();
            }
        });
        info.addView(modeChip, new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT));
        status = Ui.text(c, "", 11, Ui.SUB, false);
        status.setSingleLine(true);
        status.setEllipsize(TextUtils.TruncateAt.END);
        status.setMaxWidth(dp(118));
        status.setPadding(dp(2), dp(2), 0, 0);
        info.addView(status);
        bar.addView(info);

        buttons = new LinearLayout(c);
        buttons.setOrientation(LinearLayout.HORIZONTAL);
        buttons.setGravity(Gravity.CENTER_VERTICAL);
        bar.addView(buttons);

        root.addView(bar, new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.WRAP_CONTENT, FrameLayout.LayoutParams.WRAP_CONTENT));

        // ---- collapsed bubble
        bubble = new FrameLayout(c);
        bubble.setElevation(dp(6));
        bubbleIcon = new IconView(c, IconView.TARGET);
        bubbleIcon.setIconScale(0.5f);
        bubble.addView(bubbleIcon, new FrameLayout.LayoutParams(dp(52), dp(52)));
        bubble.setOnTouchListener(new Drag(new Runnable() {
            @Override
            public void run() {
                setCollapsed(false);
            }
        }));
        bubble.setVisibility(View.GONE);
        root.addView(bubble, new FrameLayout.LayoutParams(dp(52), dp(52)));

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
        clampPosition();
        wm.addView(root, lp);
        attached = true;
    }

    public void detach() {
        if (!attached) return;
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

    public void clampPosition() {
        Point s = screen();
        root.measure(View.MeasureSpec.UNSPECIFIED, View.MeasureSpec.UNSPECIFIED);
        int w = root.getMeasuredWidth(), h = root.getMeasuredHeight();
        lp.x = Math.max(0, Math.min(lp.x, s.x - w));
        lp.y = Math.max(0, Math.min(lp.y, s.y - h));
        if (attached) wm.updateViewLayout(root, lp);
    }

    private void setCollapsed(boolean col) {
        collapsed = col;
        bar.setVisibility(col ? View.GONE : View.VISIBLE);
        bubble.setVisibility(col ? View.VISIBLE : View.GONE);
        render();
        root.post(new Runnable() {
            @Override
            public void run() {
                if (attached) clampPosition();
            }
        });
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
        // bubble color reflects what is running
        int a = Ui.ACCENT, b = Ui.ACCENT2;
        if (state == RECORDING) { a = Ui.RED; b = 0xFFFF7A59; }
        else if (state == PLAYING || state == CLICKING) { a = Ui.GREEN; b = 0xFF1FB5A8; }
        bubble.setBackground(Ui.gradientOval(a, b));
        bubbleIcon.setIcon(state == RECORDING ? IconView.REC
                : (state == IDLE ? IconView.TARGET : IconView.STOP));
        bubbleIcon.setIconColor(0xFFFFFFFF);

        boolean idle = state == IDLE;
        modeChip.setVisibility(idle ? View.VISIBLE : View.GONE);
        modeChip.setText(mode == 0 ? "매크로  ⇄" : "오토클릭  ⇄");
        status.setTextColor(idle ? Ui.SUB : (state == RECORDING ? 0xFFFF8A95 : 0xFF7BE8AE));
        status.setTextSize(idle ? 11 : 13);

        buttons.removeAllViews();
        switch (state) {
            case IDLE:
                if (mode == 0) {
                    addButton(IconView.REC, Ui.RED, Ui.ripple(Ui.oval(0xFF2B2F3B)), new Runnable() {
                        public void run() { actions.onRecord(); }
                    });
                    addButton(IconView.PLAY, 0xFFFFFFFF, Ui.ripple(Ui.gradientOval(Ui.ACCENT, Ui.ACCENT2)), new Runnable() {
                        public void run() { actions.onPlay(); }
                    });
                } else {
                    addButton(IconView.PLUS, 0xFFFFFFFF, Ui.ripple(Ui.oval(0xFF2B2F3B)), new Runnable() {
                        public void run() { actions.onAddTarget(); }
                    });
                    addButton(IconView.MINUS, 0xFFFFFFFF, Ui.ripple(Ui.oval(0xFF2B2F3B)), new Runnable() {
                        public void run() { actions.onRemoveTarget(); }
                    });
                    addButton(IconView.PLAY, 0xFFFFFFFF, Ui.ripple(Ui.gradientOval(Ui.GREEN, 0xFF1FB5A8)), new Runnable() {
                        public void run() { actions.onAutoStart(); }
                    });
                }
                addDivider();
                addButton(IconView.HOME, Ui.SUB, Ui.ripple(Ui.oval(0x00000000)), new Runnable() {
                    public void run() { actions.onHome(); }
                });
                addButton(IconView.CLOSE, Ui.SUB, Ui.ripple(Ui.oval(0x00000000)), new Runnable() {
                    public void run() { actions.onClose(); }
                });
                break;
            case RECORDING:
                addButton(IconView.STOP, 0xFFFFFFFF, Ui.ripple(Ui.oval(Ui.RED)), new Runnable() {
                    public void run() { actions.onStop(); }
                });
                addButton(IconView.CLOSE, Ui.SUB, Ui.ripple(Ui.oval(0xFF2B2F3B)), new Runnable() {
                    public void run() { actions.onCancelRecord(); }
                });
                break;
            default:
                addButton(IconView.STOP, 0xFFFFFFFF, Ui.ripple(Ui.oval(Ui.RED)), new Runnable() {
                    public void run() { actions.onStop(); }
                });
                break;
        }
    }

    private void addButton(int icon, int color, android.graphics.drawable.Drawable bg, final Runnable r) {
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
        LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(dp(42), dp(42));
        p.leftMargin = dp(3);
        p.rightMargin = dp(3);
        buttons.addView(v, p);
    }

    private void addDivider() {
        View d = new View(c);
        d.setBackgroundColor(0xFF323846);
        LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(dp(1), dp(24));
        p.leftMargin = dp(4);
        p.rightMargin = dp(2);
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
                        lp.x = lx + (int) dx;
                        lp.y = ly + (int) dy;
                        clampPosition();
                    }
                    return true;
                case MotionEvent.ACTION_UP:
                    v.setPressed(false);
                    if (!moved) onTap.run();
                    else Prefs.sp(c).edit().putInt(Prefs.BAR_X, lp.x).putInt(Prefs.BAR_Y, lp.y).apply();
                    return true;
                case MotionEvent.ACTION_CANCEL:
                    v.setPressed(false);
                    return true;
            }
            return false;
        }
    }
}
