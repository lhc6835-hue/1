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
        FloatingBar.Actions, RecordOverlay.Listener, Player.Listener, AutoClicker.Listener,
        TouchSniffer.Callback {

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
    // passive recording through Shizuku (no overlay in the way)
    private TouchSniffer sniffer;
    private final TouchSniffer.Geometry geo = new TouchSniffer.Geometry();
    private boolean sniffing;
    // capture without Shizuku: a grid of small catch windows (see CaptureGrid)
    private CaptureGrid grid;
    private TouchAssembler assembler;
    private long injectedHitAt = -1000;

    // app guard: macros only run while their app is on screen
    static final String SYSTEM_UI = "#system";
    private final java.util.HashMap<Integer, String> windowPkgs = new java.util.HashMap<>();
    private String fgCache;
    private long fgAt;
    private final java.util.HashMap<String, Integer> recApps = new java.util.HashMap<>();
    private String runPkg;

    // touch indicator
    private TouchIndicator indicator;
    private WindowManager.LayoutParams indLp;

    // countdown / auto stop / macro picker
    private int runToken;
    private boolean counting;
    private android.widget.TextView countdown;
    private android.widget.LinearLayout picker;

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
        Player.Gate gate = new Player.Gate() {
            @Override
            public boolean canRun() {
                return appAllowed(runPkg);
            }
        };
        player.setGate(gate);
        clicker.setGate(gate);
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
                && (state == FloatingBar.PLAYING || state == FloatingBar.CLICKING)
                && Prefs.flag(this, Prefs.VOLUME_STOP, true)) {
            if (e.getAction() == KeyEvent.ACTION_DOWN) onStop();
            return true;
        }
        return false;
    }

    @Override
    public void onConfigurationChanged(Configuration newConfig) {
        super.onConfigurationChanged(newConfig);
        Point s = screen();
        geo.set(s.x, s.y, wm.getDefaultDisplay().getRotation());
        if (rec != null) {
            recLp.width = s.x;
            recLp.height = s.y;
            wm.updateViewLayout(rec, recLp);
            if (grid != null && grid.isShown()) {
                if (live != null) live.reset();
                assembler.reset();
                grid.show(s.x, s.y);
                if (bar != null) bar.bringToFront();
            }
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
        hidePicker();
        if (bar != null) bar.detach();
    }

    /** Recreates the bar so size/opacity/haptics settings take effect. */
    public void rebuildBar() {
        if (bar == null) return;
        boolean shown = bar.isAttached();
        hidePicker();
        bar.detach();
        bar = new FloatingBar(this, wm, this);
        bar.setMode(mode);
        bar.setState(state);
        if (shown) {
            bar.attach();
            updateIdleStatus();
        }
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
        if (state == FloatingBar.CLICKING) onClickFinished("타겟 초기화됨");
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
        runToken++;
        cancelCountdown();
        hidePicker();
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

    // ================================================================ countdown + auto stop

    /** Runs start after the optional countdown, then arms the optional auto-stop timer. */
    private void launch(final Runnable start) {
        final int t = ++runToken;
        int secs = Prefs.getInt(this, Prefs.COUNTDOWN);
        if (secs <= 0) {
            start.run();
            armAutoStop(t);
            return;
        }
        counting = true;
        countdown = new android.widget.TextView(this);
        countdown.setTextColor(0xFFFFFFFF);
        countdown.setTextSize(android.util.TypedValue.COMPLEX_UNIT_SP, 44);
        countdown.setTypeface(android.graphics.Typeface.DEFAULT_BOLD);
        countdown.setGravity(Gravity.CENTER);
        countdown.setBackground(Ui.oval(0xCC1C1D20));
        WindowManager.LayoutParams lp = params(dp(110), dp(110), false);
        lp.gravity = Gravity.CENTER;
        wm.addView(countdown, lp);
        tick(t, secs, start);
    }

    private void tick(final int t, final int left, final Runnable start) {
        if (t != runToken || !counting) return;
        if (left <= 0) {
            cancelCountdown();
            start.run();
            armAutoStop(t);
            return;
        }
        countdown.setText(String.valueOf(left));
        bar.setStatus(left + "초 후\n시작");
        h.postDelayed(new Runnable() {
            @Override
            public void run() {
                tick(t, left - 1, start);
            }
        }, 1000);
    }

    private void cancelCountdown() {
        counting = false;
        if (countdown != null) {
            try {
                wm.removeView(countdown);
            } catch (RuntimeException ignored) {
            }
            countdown = null;
        }
    }

    private void armAutoStop(final int t) {
        final int mins = Prefs.getInt(this, Prefs.AUTO_STOP);
        if (mins <= 0) return;
        h.postDelayed(new Runnable() {
            @Override
            public void run() {
                if (t != runToken) return;
                if (state == FloatingBar.PLAYING) player.stop("자동 정지 (" + mins + "분)");
                else if (state == FloatingBar.CLICKING) clicker.stop("자동 정지 (" + mins + "분)");
            }
        }, mins * 60000L);
    }

    // ================================================================ macro picker (from the bar)

    @Override
    public void onPickMacro() {
        if (picker != null) {
            hidePicker();
            return;
        }
        List<Macro> list = Macro.loadAll(this);
        if (list.isEmpty()) {
            toast("저장된 매크로가 없습니다");
            return;
        }
        Macro active = Macro.findActive(this, list);
        picker = new android.widget.LinearLayout(this);
        picker.setOrientation(android.widget.LinearLayout.VERTICAL);
        picker.setPadding(dp(6), dp(10), dp(6), dp(6));
        picker.setBackground(Ui.roundStroke(0xFA1C1D20, dp(16), 0xFF34353A, dp(1)));
        android.widget.TextView title = Ui.text(this, "매크로 선택", 13, Ui.SUB, false);
        title.setPadding(dp(12), 0, 0, dp(6));
        picker.addView(title);
        android.widget.ScrollView sv = new android.widget.ScrollView(this);
        android.widget.LinearLayout items = new android.widget.LinearLayout(this);
        items.setOrientation(android.widget.LinearLayout.VERTICAL);
        sv.addView(items);
        for (int i = list.size() - 1; i >= 0; i--) {
            final Macro m = list.get(i);
            boolean on = active != null && active.id.equals(m.id);
            android.widget.LinearLayout row = new android.widget.LinearLayout(this);
            row.setGravity(Gravity.CENTER_VERTICAL);
            row.setPadding(dp(10), dp(10), dp(12), dp(10));
            row.setBackground(Ui.ripple(Ui.round(on ? Ui.CARD2 : 0x00000000, dp(10))));
            IconView check = new IconView(this, IconView.CHECK);
            check.setIconColor(on ? Ui.ACCENT : 0x00000000).setIconScale(0.7f);
            row.addView(check, new android.widget.LinearLayout.LayoutParams(dp(22), dp(22)));
            android.widget.TextView name = Ui.text(this, m.name, 15, Ui.TEXT, on);
            name.setSingleLine(true);
            name.setEllipsize(android.text.TextUtils.TruncateAt.END);
            name.setPadding(dp(8), 0, dp(8), 0);
            row.addView(name, new android.widget.LinearLayout.LayoutParams(0, -2, 1));
            row.addView(Ui.text(this, m.gestures.size() + "동작", 12, Ui.SUB, false));
            row.setOnClickListener(new View.OnClickListener() {
                @Override
                public void onClick(View v) {
                    Prefs.setActiveMacro(TapService.this, m.id);
                    hidePicker();
                    updateIdleStatus();
                }
            });
            items.addView(row, new android.widget.LinearLayout.LayoutParams(-1, -2));
        }
        int maxH = Math.min(dp(340), screen().y / 2);
        picker.addView(sv, new android.widget.LinearLayout.LayoutParams(-1, -2));
        sv.measure(View.MeasureSpec.makeMeasureSpec(dp(260), View.MeasureSpec.EXACTLY), View.MeasureSpec.UNSPECIFIED);
        if (sv.getMeasuredHeight() > maxH) sv.getLayoutParams().height = maxH;
        WindowManager.LayoutParams lp = params(dp(260), WindowManager.LayoutParams.WRAP_CONTENT, true);
        lp.flags |= WindowManager.LayoutParams.FLAG_WATCH_OUTSIDE_TOUCH;
        lp.gravity = Gravity.CENTER;
        picker.setOnTouchListener(new View.OnTouchListener() {
            @Override
            public boolean onTouch(View v, MotionEvent e) {
                if (e.getActionMasked() == MotionEvent.ACTION_OUTSIDE) {
                    hidePicker();
                    return true;
                }
                return false;
            }
        });
        wm.addView(picker, lp);
    }

    private void hidePicker() {
        if (picker == null) return;
        try {
            wm.removeView(picker);
        } catch (RuntimeException ignored) {
        }
        picker = null;
    }

    @Override
    public void onRecord() {
        if (state != FloatingBar.IDLE) return;
        hidePicker();
        recMacro = new Macro();
        recStart = SystemClock.uptimeMillis();
        recApps.clear();
        Point s = screen();
        rec = new RecordOverlay(this, this);
        geo.set(s.x, s.y, wm.getDefaultDisplay().getRotation());
        sniffing = Prefs.flag(this, Prefs.USE_SHIZUKU, true) && Shz.ready();
        // The overlay only draws the red frame; touches are caught by the grid (or read via Shizuku).
        recLp = params(s.x, s.y, false);
        liveActive = !sniffing && Prefs.liveForward(this);
        if (assembler == null) {
            assembler = new TouchAssembler(this);
            assembler.setOnInjectedHit(new Runnable() {
                @Override
                public void run() {
                    injectedHitAt = SystemClock.uptimeMillis();
                    if (live != null) live.injectedTooEarly();
                }
            });
        }
        assembler.reset();
        if (grid == null) grid = new CaptureGrid(this, wm, assembler);
        if (live == null) {
            live = new LiveForwarder(h, new LiveForwarder.Host() {
                @Override
                public void openCapture(float x, float y) {
                    if (rec == null) return;
                    untouchableAt = SystemClock.uptimeMillis();
                    grid.open(x, y);
                }

                @Override
                public void closeCapture() {
                    if (rec == null) return;
                    grid.closeAll();
                }

                @Override
                public boolean dispatch(GestureDescription g, GestureResultCallback cb, Handler handler) {
                    return dispatchGesture(g, cb, handler);
                }
            });
        }
        live.reset();
        wm.addView(rec, recLp);
        if (sniffing) {
            if (sniffer == null) sniffer = new TouchSniffer(h, geo, this);
            sniffer.start();
        } else {
            grid.show(s.x, s.y);
        }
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
                if (counting) onPlayFinished("취소됨");
                else player.stop("재생 정지됨");
                break;
            case FloatingBar.CLICKING:
                if (counting) onClickFinished("취소됨");
                else clicker.stop("클릭 정지됨");
                break;
        }
    }

    @Override
    public void onCancelRecord() {
        if (state != FloatingBar.RECORDING) return;
        removeRecorder();
        recMacro = null;
        setState(FloatingBar.IDLE);
        toast("녹화 취소됨");
    }

    private void removeRecorder() {
        forwardToken++;
        if (sniffer != null) sniffer.stop();
        sniffing = false;
        if (grid != null) grid.hide();
        if (assembler != null) assembler.reset();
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
            toast("녹화된 동작이 없습니다");
            return;
        }
        // remember the app, unless the recording went through several apps on purpose
        if (recApps.size() == 1) {
            m.pkg = recApps.keySet().iterator().next();
            m.appLabel = appLabel(m.pkg);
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
        toast(name + " 저장됨 · 동작 " + m.gestures.size() + "개");
    }

    @Override
    public void onGestureRecorded(RecordOverlay.RecGesture r) {
        if (recMacro == null || r.strokes.isEmpty()) return;
        String app = foregroundApp(true);
        if (app != null && !app.equals(SYSTEM_UI) && !app.equals(getPackageName())) {
            Integer c = recApps.get(app);
            recApps.put(app, c == null ? 1 : c + 1);
        }
        Macro.Gesture g = new Macro.Gesture();
        g.start = Math.max(0, r.down - recStart);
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
                double[] p = rs.pts.get(i);
                s.xs[k] = (float) p[0];
                s.ys[k] = (float) p[1];
                s.ts[k] = Math.max(0, (long) p[2] - rs.start);
                k++;
            }
            if (addLast) {
                double[] p = rs.pts.get(n - 1);
                s.xs[k] = (float) p[0];
                s.ys[k] = (float) p[1];
                s.ts[k] = Math.max(0, (long) p[2] - rs.start);
            }
            g.strokes.add(s);
        }
        recMacro.gestures.add(g);
        recTick.run();
        h.removeCallbacks(recTick);
        h.postDelayed(recTick, 500);
        if (sniffing) return; // the app already got the real touch
        if (!liveActive) forward(g);
        else if (live.isBroken()) fallBackFromLive("실시간 입력이 불안정해 기본 방식으로 녹화합니다");
    }

    // ---- passive recording (Shizuku)

    @Override
    public void onSniffedGesture(RecordOverlay.RecGesture g) {
        if (!sniffing || recMacro == null || g.strokes.isEmpty()) return;
        double[] first = g.strokes.get(0).pts.get(0);
        if (bar != null && bar.contains((float) first[0], (float) first[1])) return; // menu taps
        onGestureRecorded(g);
    }

    @Override
    public void onSniffedDown(float x, float y) {
        if (sniffing && rec != null && (bar == null || !bar.contains(x, y))) rec.ripple(x, y);
    }

    @Override
    public void onSniffError(String message) {
        if (!sniffing || rec == null) return;
        sniffing = false;
        liveActive = Prefs.liveForward(this);
        if (live != null) live.reset();
        assembler.reset();
        Point s = screen();
        grid.show(s.x, s.y);
        bar.bringToFront();
        toast(message + " · 기본 방식으로 녹화합니다");
    }

    // ---- live pass-through while recording

    @Override
    public void onFingerDown(int pointerId, float x, float y) {
        if (rec != null) rec.ripple(x, y);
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
        long now = SystemClock.uptimeMillis();
        // a cancel caused by our own touch landing on the layer is handled by waiting longer instead
        if (now - injectedHitAt > 300 && now - untouchableAt < 400) {
            Prefs.sp(this).edit().putBoolean(Prefs.LIVE_BROKEN, true).apply();
            fallBackFromLive("이 기기는 실시간 입력을 지원하지 않아 기본 방식으로 녹화합니다");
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
        grid.openAll();
        final Runnable restore = new Runnable() {
            @Override
            public void run() {
                if (token != forwardToken || rec == null) return;
                grid.closeAll();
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
        hidePicker();
        final Macro m = Macro.findActive(this, Macro.loadAll(this));
        if (m == null || m.gestures.isEmpty()) {
            toast("먼저 ● 버튼으로 녹화하세요");
            return;
        }
        setState(FloatingBar.PLAYING);
        runPkg = m.pkg != null ? m.pkg : usableApp(foregroundApp(true));
        if (runPkg != null && !appAllowed(runPkg)) {
            toast("'" + (m.appLabel != null ? m.appLabel : appLabel(runPkg)) + "' 화면에서만 재생됩니다. 앱을 열면 시작합니다");
        }
        launch(new Runnable() {
            @Override
            public void run() {
                showIndicator();
                player.start(m, m.speed / 100f, m.repeat, m.loopDelay);
            }
        });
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
            toast("타겟은 최대 20개입니다");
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
            toast("타겟을 원하는 위치로 옮긴 뒤 ▶");
            return;
        }
        List<PointF> pts = targetCenters();
        for (int i = 0; i < targets.size(); i++) {
            targets.get(i).setRunning(true);
            setTouchable(targets.get(i), targetLps.get(i), false);
        }
        setState(FloatingBar.CLICKING);
        runPkg = usableApp(foregroundApp(true));
        final List<PointF> fpts = pts;
        launch(new Runnable() {
            @Override
            public void run() {
                showIndicator();
                clicker.start(fpts,
                        Prefs.getInt(TapService.this, Prefs.AC_INTERVAL),
                        Prefs.getInt(TapService.this, Prefs.AC_CYCLES),
                        Prefs.getInt(TapService.this, Prefs.AC_PRESS));
            }
        });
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
        toast("플로팅 메뉴 닫힘");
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
    public void onPlayPaused(boolean paused) {
        if (paused) bar.setStatus("⏸ 대기\n앱 밖");
        else bar.setStatus("▶");
    }

    @Override
    public void onClickPaused(boolean paused) {
        if (paused) bar.setStatus("⏸ 대기\n앱 밖");
        else bar.setStatus("⚡");
    }

    // ================================================================ app guard

    private static String usableApp(String pkg) {
        return pkg == null || pkg.equals(SYSTEM_UI) ? null : pkg;
    }

    /** True if nothing should stop a macro meant for {@code pkg} from running right now. */
    boolean appAllowed(String pkg) {
        if (pkg == null || !Prefs.flag(this, Prefs.APP_GUARD, true)) return true;
        String fg = foregroundApp(false);
        return fg == null || fg.equals(pkg); // unknown -> don't block
    }

    /**
     * Package of the app on screen, {@link #SYSTEM_UI} when a system panel (notification shade,
     * recents, lock screen) covers most of the screen, or null when it can't be told.
     */
    String foregroundApp(boolean fresh) {
        long now = SystemClock.uptimeMillis();
        if (!fresh && now - fgAt < 250) return fgCache;
        fgAt = now;
        fgCache = null;
        List<android.view.accessibility.AccessibilityWindowInfo> ws;
        try {
            ws = getWindows();
        } catch (RuntimeException e) {
            return null;
        }
        if (ws == null || ws.isEmpty()) return null;
        android.view.accessibility.AccessibilityWindowInfo top = null;
        for (android.view.accessibility.AccessibilityWindowInfo w : ws) {
            if (w.getType() == android.view.accessibility.AccessibilityWindowInfo.TYPE_APPLICATION
                    && (top == null || w.getLayer() > top.getLayer())) top = w;
        }
        Point s = screen();
        android.graphics.Rect r = new android.graphics.Rect();
        for (android.view.accessibility.AccessibilityWindowInfo w : ws) {
            if (w.getType() != android.view.accessibility.AccessibilityWindowInfo.TYPE_SYSTEM) continue;
            if (top != null && w.getLayer() < top.getLayer()) continue;
            w.getBoundsInScreen(r);
            if ((long) r.width() * r.height() > (long) s.x * s.y * 6 / 10) {
                fgCache = SYSTEM_UI;
                return fgCache;
            }
        }
        if (top == null) return null;
        String pkg = windowPkgs.get(top.getId());
        if (pkg == null) {
            try {
                android.view.accessibility.AccessibilityNodeInfo root = top.getRoot();
                if (root != null && root.getPackageName() != null) pkg = root.getPackageName().toString();
            } catch (RuntimeException ignored) {
            }
            if (pkg == null) return null;
            if (windowPkgs.size() > 64) windowPkgs.clear();
            windowPkgs.put(top.getId(), pkg);
        }
        fgCache = pkg;
        return pkg;
    }

    String appLabel(String pkg) {
        try {
            android.content.pm.PackageManager pm = getPackageManager();
            return pm.getApplicationLabel(pm.getApplicationInfo(pkg, 0)).toString();
        } catch (Exception e) {
            return pkg;
        }
    }

    @Override
    public void onPlayDispatch(Macro.Gesture g, float speed) {
        if (indicator != null) indicator.show(g, speed);
    }

    @Override
    public void onPlayFinished(String message) {
        runToken++;
        cancelCountdown();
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
        runToken++;
        cancelCountdown();
        hideIndicator();
        for (int i = 0; i < targets.size(); i++) {
            targets.get(i).setRunning(false);
            setTouchable(targets.get(i), targetLps.get(i), true);
        }
        setState(FloatingBar.IDLE);
        toast(message);
    }
}
