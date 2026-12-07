package com.autotap.macro;

import android.accessibilityservice.AccessibilityService;
import android.accessibilityservice.GestureDescription;
import android.content.Intent;
import android.content.res.Configuration;
import android.graphics.PixelFormat;
import android.graphics.Point;
import android.graphics.PointF;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewConfiguration;
import android.view.WindowManager;
import android.view.accessibility.AccessibilityEvent;
import android.widget.Toast;

import java.util.ArrayList;
import java.util.List;

/**
 * The accessibility service does all the on-screen work: it owns the floating bar,
 * records touches, replays macros and runs the auto clicker.
 */
public class TapService extends AccessibilityService implements
        FloatingBar.Actions, RecordOverlay.Listener, Player.Listener, AutoClicker.Listener {

    private static TapService instance;

    public static TapService get() {
        return instance;
    }

    private final Handler h = new Handler(Looper.getMainLooper());
    private WindowManager wm;
    private FloatingBar bar;
    private Player player;
    private AutoClicker clicker;

    private int state = FloatingBar.IDLE;
    private int mode;

    // recording
    private RecordOverlay rec;
    private WindowManager.LayoutParams recLp;
    private Macro recMacro;
    private long recStart;
    private int forwardToken;
    private LiveForwarder live;
    private boolean liveActive;
    private long untouchableAt;

    // touch indicator
    private TouchIndicator indicator;
    private WindowManager.LayoutParams indLp;

    // auto click targets
    private final List<TargetView> targets = new ArrayList<>();
    private final List<WindowManager.LayoutParams> targetLps = new ArrayList<>();

    // ================================================================ lifecycle

    @Override
    protected void onServiceConnected() {
        super.onServiceConnected();
        instance = this;
        wm = (WindowManager) getSystemService(WINDOW_SERVICE);
        player = new Player(this, this);
        clicker = new AutoClicker(this, this);
        mode = Prefs.getInt(this, Prefs.MODE) == 1 ? 1 : 0;
        bar = new FloatingBar(this, wm, this);
        bar.setMode(mode);
        showBar();
    }

    @Override
    public void onAccessibilityEvent(AccessibilityEvent event) {
        // Not needed: we only inject gestures.
    }

    @Override
    public void onInterrupt() {
    }

    @Override
    public boolean onUnbind(Intent intent) {
        shutdown();
        return super.onUnbind(intent);
    }

    @Override
    public void onDestroy() {
        shutdown();
        super.onDestroy();
    }

    private void shutdown() {
        if (instance == this) instance = null;
        if (bar == null) return;
        stopAll();
        hideTargets();
        bar.detach();
    }

    @Override
    protected boolean onKeyEvent(KeyEvent e) {
        if (e.getKeyCode() == KeyEvent.KEYCODE_VOLUME_DOWN
                && (state == FloatingBar.PLAYING || state == FloatingBar.CLICKING)) {
            if (e.getAction() == KeyEvent.ACTION_DOWN) onStop();
            return true;
        }
        return false;
    }

    @Override
    public void onConfigurationChanged(Configuration newConfig) {
        super.onConfigurationChanged(newConfig);
        Point s = screen();
        if (rec != null) {
            recLp.width = s.x;
            recLp.height = s.y;
            wm.updateViewLayout(rec, recLp);
        }
        if (indicator != null) {
            indLp.width = s.x;
            indLp.height = s.y;
            wm.updateViewLayout(indicator, indLp);
        }
        if (bar != null && bar.isAttached()) bar.clampPosition();
    }

    // ================================================================ public API (used by MainActivity)

    public boolean isBarShown() {
        return bar != null && bar.isAttached();
    }

    public void showBar() {
        if (bar == null) return;
        bar.attach();
        if (mode == 1) showTargets();
        bar.setState(state);
        updateIdleStatus();
    }

    public void hideBar() {
        stopAll();
        hideTargets();
        if (bar != null) bar.detach();
    }

    /** Called by the app after macros are renamed/deleted/selected. */
    public void refresh() {
        if (state == FloatingBar.IDLE) updateIdleStatus();
    }

    public void resetTargets() {
        if (state == FloatingBar.CLICKING) clicker.stop(null);
        hideTargets();
        Prefs.setTargets(this, new ArrayList<PointF>());
        if (mode == 1 && isBarShown()) showTargets();
        if (state == FloatingBar.CLICKING) onClickFinished("타겟을 초기화했어요");
        refresh();
    }

    // ================================================================ helpers

    private int dp(float v) {
        return Ui.dp(this, v);
    }

    private Point screen() {
        Point p = new Point();
        wm.getDefaultDisplay().getRealSize(p);
        return p;
    }

    private WindowManager.LayoutParams params(int w, int hgt, boolean touchable) {
        int flags = WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE
                | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN
                | WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS;
        if (!touchable) flags |= WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE;
        WindowManager.LayoutParams lp = new WindowManager.LayoutParams(w, hgt,
                WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY, flags, PixelFormat.TRANSLUCENT);
        lp.gravity = Gravity.TOP | Gravity.LEFT;
        if (Build.VERSION.SDK_INT >= 28) {
            lp.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
        }
        return lp;
    }

    private void setTouchable(View v, WindowManager.LayoutParams lp, boolean touchable) {
        if (touchable) lp.flags &= ~WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE;
        else lp.flags |= WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE;
        try {
            wm.updateViewLayout(v, lp);
        } catch (RuntimeException ignored) {
        }
    }

    private void toast(String s) {
        Toast.makeText(this, s, Toast.LENGTH_SHORT).show();
    }

    private void setState(int s) {
        state = s;
        bar.setState(s);
        if (s == FloatingBar.IDLE) updateIdleStatus();
    }

    private void updateIdleStatus() {
        if (bar == null) return;
        if (mode == 0) {
            List<Macro> list = Macro.loadAll(this);
            Macro m = Macro.findActive(this, list);
            bar.setStatus(m == null ? "녹화한\n매크로\n없음" : m.name + "\n" + m.gestures.size() + "동작");
        } else {
            bar.setStatus(targets.isEmpty() ? "＋로\n타겟\n추가" : "타겟\n" + targets.size() + "개");
        }
    }

    private void stopAll() {
        if (state == FloatingBar.RECORDING) finishRecording();
        if (player != null) player.stop(null);
        if (clicker != null) clicker.stop(null);
        hideIndicator();
        for (int i = 0; i < targets.size(); i++) {
            targets.get(i).setRunning(false);
            setTouchable(targets.get(i), targetLps.get(i), true);
        }
        state = FloatingBar.IDLE;
        if (bar != null) {
            bar.setState(state);
            updateIdleStatus();
        }
    }

    private void showIndicator() {
        if (indicator != null || !Prefs.showTouches(this)) return;
        Point s = screen();
        indicator = new TouchIndicator(this);
        indLp = params(s.x, s.y, false);
        wm.addView(indicator, indLp);
        bar.bringToFront();
    }

    private void hideIndicator() {
        if (indicator == null) return;
        try {
            wm.removeView(indicator);
        } catch (RuntimeException ignored) {
        }
        indicator = null;
    }

    // ================================================================ bar actions

    @Override
    public void onRecord() {
        if (state != FloatingBar.IDLE) return;
        recMacro = new Macro();
        recStart = SystemClock.uptimeMillis();
        Point s = screen();
        rec = new RecordOverlay(this, this);
        recLp = params(s.x, s.y, true);
        liveActive = Prefs.liveForward(this);
        if (live == null) {
            live = new LiveForwarder(h, new LiveForwarder.Host() {
                @Override
                public void setCaptureTouchable(boolean touchable) {
                    if (rec == null) return;
                    if (!touchable) untouchableAt = SystemClock.uptimeMillis();
                    setTouchable(rec, recLp, touchable);
                }

                @Override
                public boolean dispatch(GestureDescription g, GestureResultCallback cb, Handler handler) {
                    return dispatchGesture(g, cb, handler);
                }
            });
        }
        live.reset();
        wm.addView(rec, recLp);
        bar.bringToFront();
        setState(FloatingBar.RECORDING);
        h.post(recTick);
    }

    private final Runnable recTick = new Runnable() {
        @Override
        public void run() {
            if (state != FloatingBar.RECORDING) return;
            bar.setStatus("● " + Ui.formatClock(SystemClock.uptimeMillis() - recStart)
                    + "\n" + recMacro.gestures.size() + "동작");
            h.postDelayed(this, 500);
        }
    };

    @Override
    public void onStop() {
        switch (state) {
            case FloatingBar.RECORDING:
                finishRecording();
                break;
            case FloatingBar.PLAYING:
                player.stop("재생을 멈췄어요");
                break;
            case FloatingBar.CLICKING:
                clicker.stop("오토클릭을 멈췄어요");
                break;
        }
    }

    @Override
    public void onCancelRecord() {
        if (state != FloatingBar.RECORDING) return;
        removeRecorder();
        recMacro = null;
        setState(FloatingBar.IDLE);
        toast("녹화를 취소했어요");
    }

    private void removeRecorder() {
        forwardToken++;
        if (live != null) live.reset();
        if (rec != null) {
            try {
                wm.removeView(rec);
            } catch (RuntimeException ignored) {
            }
            rec = null;
        }
    }

    private void finishRecording() {
        removeRecorder();
        Macro m = recMacro;
        recMacro = null;
        setState(FloatingBar.IDLE);
        if (m == null || m.gestures.isEmpty()) {
            toast("녹화된 동작이 없어요");
            return;
        }
        List<Macro> list = Macro.loadAll(this);
        int n = list.size() + 1;
        String name;
        while (true) {
            name = "매크로 " + n;
            boolean taken = false;
            for (Macro x : list) if (name.equals(x.name)) taken = true;
            if (!taken) break;
            n++;
        }
        m.id = "m" + System.currentTimeMillis();
        m.name = name;
        m.created = System.currentTimeMillis();
        list.add(m);
        Macro.saveAll(this, list);
        Prefs.setActiveMacro(this, m.id);
        updateIdleStatus();
        toast("'" + name + "' 저장 완료 · 동작 " + m.gestures.size() + "개");
    }

    @Override
    public void onGestureRecorded(RecordOverlay.RecGesture r) {
        if (recMacro == null || r.strokes.isEmpty()) return;
        Macro.Gesture g = new Macro.Gesture();
        g.start = r.down - recStart;
        for (RecordOverlay.RecStroke rs : r.strokes) {
            Macro.Stroke s = new Macro.Stroke();
            s.offset = rs.start - r.down;
            s.duration = Math.max(1, rs.end - rs.start);
            int n = rs.pts.size();
            // keep at most ~150 points per finger, evenly spaced (always keep the last)
            int step = Math.max(1, (int) Math.ceil(n / 150.0));
            int count = (n - 1) / step + 1;
            boolean addLast = (n - 1) % step != 0;
            int total = count + (addLast ? 1 : 0);
            s.xs = new float[total];
            s.ys = new float[total];
            s.ts = new long[total];
            int k = 0;
            for (int i = 0; i < n; i += step) {
                float[] p = rs.pts.get(i);
                s.xs[k] = p[0];
                s.ys[k] = p[1];
                s.ts[k] = Math.max(0, (long) p[2] - rs.start);
                k++;
            }
            if (addLast) {
                float[] p = rs.pts.get(n - 1);
                s.xs[k] = p[0];
                s.ys[k] = p[1];
                s.ts[k] = Math.max(0, (long) p[2] - rs.start);
            }
            g.strokes.add(s);
        }
        recMacro.gestures.add(g);
        recTick.run();
        h.removeCallbacks(recTick);
        h.postDelayed(recTick, 500);
        if (!liveActive) forward(g);
        else if (live.isBroken()) fallBackFromLive("실시간 전달이 잘 안 돼서 기본 방식으로 바꿨어요");
    }

    // ---- live pass-through while recording

    @Override
    public void onFingerDown(int pointerId, float x, float y) {
        if (liveActive) live.down(pointerId, x, y);
    }

    @Override
    public void onFingerMove(int pointerId, float x, float y) {
        if (liveActive) live.move(pointerId, x, y);
    }

    @Override
    public void onFingerUp(int pointerId, float x, float y) {
        if (liveActive) live.up(pointerId, x, y);
    }

    @Override
    public void onGestureCancelled() {
        if (!liveActive) return;
        live.reset();
        // Some devices cancel a touch when its window stops being touchable mid-gesture.
        // Real-time pass-through cannot work there, so switch to forwarding after release.
        if (SystemClock.uptimeMillis() - untouchableAt < 400) {
            Prefs.sp(this).edit().putBoolean(Prefs.LIVE_BROKEN, true).apply();
            fallBackFromLive("이 기기에서는 실시간 전달이 안 돼서 기본 방식으로 바꿨어요");
        }
    }

    private void fallBackFromLive(String msg) {
        liveActive = false;
        live.reset();
        toast(msg);
    }

    /** Passes the just-recorded gesture through to the app below, so the user's input still works. */
    private void forward(Macro.Gesture g) {
        final GestureDescription gd;
        try {
            gd = Macro.build(g, 1f);
        } catch (RuntimeException e) {
            return;
        }
        if (gd == null || rec == null) return;
        final int token = ++forwardToken;
        setTouchable(rec, recLp, false);
        rec.setPassThrough(true);
        final Runnable restore = new Runnable() {
            @Override
            public void run() {
                if (token != forwardToken || rec == null) return;
                setTouchable(rec, recLp, true);
                rec.setPassThrough(false);
            }
        };
        h.postDelayed(new Runnable() {
            @Override
            public void run() {
                if (token != forwardToken || rec == null) return;
                boolean ok = dispatchGesture(gd, new GestureResultCallback() {
                    @Override
                    public void onCompleted(GestureDescription d) {
                        h.postDelayed(restore, 30);
                    }

                    @Override
                    public void onCancelled(GestureDescription d) {
                        h.post(restore);
                    }
                }, h);
                if (!ok) h.post(restore);
            }
        }, 40);
        // safety net in case no callback ever arrives
        h.postDelayed(restore, 40 + g.duration() + 1000);
    }

    @Override
    public void onPlay() {
        if (state != FloatingBar.IDLE) return;
        Macro m = Macro.findActive(this, Macro.loadAll(this));
        if (m == null || m.gestures.isEmpty()) {
            toast("먼저 ● 버튼으로 동작을 녹화해 주세요");
            return;
        }
        setState(FloatingBar.PLAYING);
        showIndicator();
        player.start(m,
                Prefs.getInt(this, Prefs.MACRO_SPEED) / 100f,
                Prefs.getInt(this, Prefs.MACRO_REPEAT),
                Prefs.getInt(this, Prefs.MACRO_LOOP_DELAY));
    }

    @Override
    public void onToggleMode() {
        if (state != FloatingBar.IDLE) return;
        mode = mode == 0 ? 1 : 0;
        Prefs.putInt(this, Prefs.MODE, mode);
        if (mode == 1) showTargets();
        else hideTargets();
        bar.setMode(mode);
        updateIdleStatus();
    }

    @Override
    public void onAddTarget() {
        if (state != FloatingBar.IDLE) return;
        if (targets.size() >= 20) {
            toast("타겟은 최대 20개까지 만들 수 있어요");
            return;
        }
        Point s = screen();
        int n = targets.size();
        float cx = s.x / 2f + ((n % 3) - 1) * dp(56);
        float cy = s.y / 2f + ((n / 3) % 5 - 2) * dp(56);
        addTargetView(cx, cy);
        saveTargets();
        updateIdleStatus();
    }

    @Override
    public void onRemoveTarget() {
        if (state != FloatingBar.IDLE || targets.isEmpty()) return;
        int i = targets.size() - 1;
        try {
            wm.removeView(targets.get(i));
        } catch (RuntimeException ignored) {
        }
        targets.remove(i);
        targetLps.remove(i);
        saveTargets();
        updateIdleStatus();
    }

    @Override
    public void onAutoStart() {
        if (state != FloatingBar.IDLE) return;
        if (targets.isEmpty()) {
            onAddTarget();
            toast("타겟을 원하는 위치로 끌어다 놓고 ▶를 눌러 주세요");
            return;
        }
        List<PointF> pts = targetCenters();
        for (int i = 0; i < targets.size(); i++) {
            targets.get(i).setRunning(true);
            setTouchable(targets.get(i), targetLps.get(i), false);
        }
        setState(FloatingBar.CLICKING);
        showIndicator();
        clicker.start(pts,
                Prefs.getInt(this, Prefs.AC_INTERVAL),
                Prefs.getInt(this, Prefs.AC_CYCLES),
                Prefs.getInt(this, Prefs.AC_PRESS));
    }

    @Override
    public void onHome() {
        Intent i = new Intent(this, MainActivity.class);
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        startActivity(i);
    }

    @Override
    public void onClose() {
        hideBar();
        toast("앱에서 언제든 플로팅 메뉴를 다시 열 수 있어요");
    }

    // ================================================================ targets

    private int targetSize() {
        return dp(68);
    }

    private void showTargets() {
        if (!targets.isEmpty()) return;
        for (PointF p : Prefs.targets(this)) addTargetView(p.x, p.y);
        if (bar.isAttached()) bar.bringToFront();
    }

    private void hideTargets() {
        for (TargetView t : targets) {
            try {
                wm.removeView(t);
            } catch (RuntimeException ignored) {
            }
        }
        targets.clear();
        targetLps.clear();
    }

    private void addTargetView(float cx, float cy) {
        final int size = targetSize();
        final TargetView tv = new TargetView(this, targets.size() + 1);
        final WindowManager.LayoutParams lp = params(size, size, true);
        Point s = screen();
        lp.x = Math.max(-size / 2, Math.min(s.x - size / 2, Math.round(cx - size / 2f)));
        lp.y = Math.max(-size / 2, Math.min(s.y - size / 2, Math.round(cy - size / 2f)));
        tv.setOnTouchListener(new View.OnTouchListener() {
            float sx, sy;
            int lx, ly;
            final int slop = ViewConfiguration.get(TapService.this).getScaledTouchSlop();
            boolean moved;

            @Override
            public boolean onTouch(View v, MotionEvent e) {
                switch (e.getActionMasked()) {
                    case MotionEvent.ACTION_DOWN:
                        sx = e.getRawX();
                        sy = e.getRawY();
                        lx = lp.x;
                        ly = lp.y;
                        moved = false;
                        return true;
                    case MotionEvent.ACTION_MOVE:
                        float dx = e.getRawX() - sx, dy = e.getRawY() - sy;
                        if (!moved && Math.hypot(dx, dy) > slop) moved = true;
                        if (moved) {
                            Point sc = screen();
                            lp.x = Math.max(-size / 2, Math.min(sc.x - size / 2, lx + (int) dx));
                            lp.y = Math.max(-size / 2, Math.min(sc.y - size / 2, ly + (int) dy));
                            try {
                                wm.updateViewLayout(tv, lp);
                            } catch (RuntimeException ignored) {
                            }
                        }
                        return true;
                    case MotionEvent.ACTION_UP:
                    case MotionEvent.ACTION_CANCEL:
                        if (moved) saveTargets();
                        return true;
                }
                return false;
            }
        });
        wm.addView(tv, lp);
        targets.add(tv);
        targetLps.add(lp);
        if (bar.isAttached()) bar.bringToFront();
    }

    private List<PointF> targetCenters() {
        List<PointF> pts = new ArrayList<>();
        int[] loc = new int[2];
        for (int i = 0; i < targets.size(); i++) {
            TargetView t = targets.get(i);
            WindowManager.LayoutParams lp = targetLps.get(i);
            if (t.isAttachedToWindow() && t.getWidth() > 0) {
                t.getLocationOnScreen(loc);
                pts.add(new PointF(loc[0] + t.getWidth() / 2f, loc[1] + t.getHeight() / 2f));
            } else {
                pts.add(new PointF(lp.x + lp.width / 2f, lp.y + lp.height / 2f));
            }
        }
        return pts;
    }

    private void saveTargets() {
        // stored from the window params so saving and restoring use the same reference
        List<PointF> pts = new ArrayList<>();
        for (WindowManager.LayoutParams lp : targetLps) {
            pts.add(new PointF(lp.x + lp.width / 2f, lp.y + lp.height / 2f));
        }
        Prefs.setTargets(this, pts);
        for (int i = 0; i < targets.size(); i++) targets.get(i).setNumber(i + 1);
    }

    // ================================================================ player / clicker callbacks

    @Override
    public void onPlayProgress(int loop, int repeats, int index, int count) {
        bar.setStatus("▶ " + (loop + 1) + "/" + (repeats > 0 ? String.valueOf(repeats) : "∞")
                + "회\n" + (index + 1) + "/" + count);
    }

    @Override
    public void onPlayDispatch(Macro.Gesture g, float speed) {
        if (indicator != null) indicator.show(g, speed);
    }

    @Override
    public void onPlayFinished(String message) {
        hideIndicator();
        setState(FloatingBar.IDLE);
        toast(message);
    }

    @Override
    public void onClickProgress(long clicks, int cycle, int cycles) {
        bar.setStatus("⚡" + clicks + "번" + (cycles > 0 ? "\n" + Math.min(cycle + 1, cycles) + "/" + cycles + "회" : ""));
    }

    @Override
    public void onClickDispatch(Macro.Gesture g) {
        if (indicator != null) indicator.show(g, 1f);
    }

    @Override
    public void onClickFinished(String message) {
        hideIndicator();
        for (int i = 0; i < targets.size(); i++) {
            targets.get(i).setRunning(false);
            setTouchable(targets.get(i), targetLps.get(i), true);
        }
        setState(FloatingBar.IDLE);
        toast(message);
    }
}
