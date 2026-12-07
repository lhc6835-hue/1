package com.autotap.macro;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.DialogInterface;
import android.content.Intent;
import android.content.res.ColorStateList;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.text.InputType;
import android.text.TextUtils;
import android.view.Gravity;
import android.view.Menu;
import android.view.MenuItem;
import android.view.View;
import android.view.ViewGroup;
import android.widget.CompoundButton;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.PopupMenu;
import android.widget.ScrollView;
import android.widget.Switch;
import android.widget.TextView;
import android.widget.Toast;

import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Date;
import java.util.List;
import java.util.Locale;

/** Main screen: three tabs (macros, auto click, settings) made of grouped list cards. */
public class MainActivity extends Activity implements Shz.Listener {

    private static final int TAB_MACRO = 0, TAB_AUTO = 1, TAB_SETTINGS = 2;
    private static final int FMT_TIMES = 0, FMT_MS = 1, FMT_SPEED = 2, FMT_PCT = 3, FMT_SEC = 4, FMT_MIN = 5;

    private final Handler h = new Handler(Looper.getMainLooper());
    private LinearLayout topBar, page, nav;
    private ScrollView scroll;
    private int tab = TAB_MACRO;
    private boolean resumed;

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        if (b != null) tab = b.getInt("tab", TAB_MACRO);
        getWindow().setStatusBarColor(Ui.BG);
        getWindow().setNavigationBarColor(Ui.CARD);

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(Ui.BG);

        topBar = new LinearLayout(this);
        topBar.setOrientation(LinearLayout.HORIZONTAL);
        topBar.setGravity(Gravity.CENTER_VERTICAL);
        topBar.setPadding(dp(20), dp(14), dp(16), dp(10));
        root.addView(topBar, matchWrap());

        scroll = new ScrollView(this);
        scroll.setFillViewport(true);
        page = new LinearLayout(this);
        page.setOrientation(LinearLayout.VERTICAL);
        page.setPadding(dp(16), dp(4), dp(16), dp(28));
        scroll.addView(page, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        root.addView(scroll, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1));

        View line = new View(this);
        line.setBackgroundColor(Ui.STROKE);
        root.addView(line, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, Math.max(1, dp(0.7f))));
        nav = new LinearLayout(this);
        nav.setOrientation(LinearLayout.HORIZONTAL);
        nav.setBackgroundColor(Ui.CARD);
        nav.setPadding(0, dp(6), 0, dp(6));
        root.addView(nav, matchWrap());

        setContentView(root);
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        out.putInt("tab", tab);
    }

    @Override
    protected void onResume() {
        super.onResume();
        resumed = true;
        Shz.addListener(this);
        rebuild();
        // the service may connect a moment after returning from system settings
        if (TapService.get() == null) {
            h.postDelayed(new Runnable() {
                @Override
                public void run() {
                    if (resumed) rebuild();
                }
            }, 900);
        }
    }

    @Override
    protected void onPause() {
        super.onPause();
        resumed = false;
        Shz.removeListener(this);
    }

    @Override
    public void onShizukuChanged() {
        if (resumed) rebuild();
    }

    private int dp(float v) {
        return Ui.dp(this, v);
    }

    private void rebuild() {
        int y = scroll.getScrollY();
        buildTopBar();
        buildNav();
        page.removeAllViews();
        if (TapService.get() == null) permissionBanner();
        switch (tab) {
            case TAB_MACRO:
                macroTab();
                break;
            case TAB_AUTO:
                autoTab();
                break;
            default:
                settingsTab();
                break;
        }
        scroll.scrollTo(0, y);
    }

    private void switchTab(int t) {
        if (t == tab) return;
        tab = t;
        rebuild();
        scroll.scrollTo(0, 0);
    }

    // ============================================================ chrome

    private void buildTopBar() {
        topBar.removeAllViews();
        String title = tab == TAB_MACRO ? "매크로" : tab == TAB_AUTO ? "오토클릭" : "설정";
        topBar.addView(Ui.text(this, title, 24, Ui.TEXT, true),
                new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1));

        final TapService svc = TapService.get();
        if (svc == null) {
            topBar.addView(pill("서비스 꺼짐", Ui.SUB, Ui.CARD2));
            return;
        }
        final boolean shown = svc.isBarShown();
        TextView p = pill(shown ? "메뉴 숨기기" : "메뉴 띄우기", shown ? Ui.TEXT : 0xFFFFFFFF, shown ? Ui.CARD2 : Ui.ACCENT);
        p.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                if (svc.isBarShown()) {
                    svc.hideBar();
                } else {
                    svc.showBar();
                    moveTaskToBack(true);
                }
                rebuild();
            }
        });
        topBar.addView(p);
    }

    private TextView pill(String s, int fg, int bg) {
        TextView t = Ui.text(this, s, 13, fg, true);
        t.setPadding(dp(14), dp(7), dp(14), dp(7));
        t.setBackground(Ui.ripple(Ui.round(bg, dp(16))));
        return t;
    }

    private void buildNav() {
        nav.removeAllViews();
        navItem(TAB_MACRO, IconView.LIST, "매크로");
        navItem(TAB_AUTO, IconView.TARGET, "오토클릭");
        navItem(TAB_SETTINGS, IconView.GEAR, "설정");
    }

    private void navItem(final int t, int icon, String label) {
        boolean on = tab == t;
        int color = on ? Ui.TEXT : 0xFF6C6E75;
        LinearLayout item = new LinearLayout(this);
        item.setOrientation(LinearLayout.VERTICAL);
        item.setGravity(Gravity.CENTER);
        item.setPadding(0, dp(4), 0, dp(4));
        item.setBackground(Ui.ripple(Ui.round(0x00000000, dp(12))));
        IconView ic = new IconView(this, icon);
        ic.setIconColor(color).setIconScale(0.62f);
        item.addView(ic, new LinearLayout.LayoutParams(dp(26), dp(26)));
        item.addView(Ui.text(this, label, 11, color, on));
        item.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                switchTab(t);
            }
        });
        nav.addView(item, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1));
    }

    private void permissionBanner() {
        LinearLayout c = new LinearLayout(this);
        c.setOrientation(LinearLayout.VERTICAL);
        c.setPadding(dp(16), dp(14), dp(16), dp(14));
        c.setBackground(Ui.roundStroke(0xFF2A2214, dp(14), 0x55F5A623, dp(1)));
        c.addView(Ui.text(this, "접근성 권한이 꺼져 있습니다", 15, Ui.TEXT, true));
        TextView sub = Ui.text(this, "화면을 대신 눌러 주려면 필요합니다. 설정 → 접근성 → 설치된 앱 → 오토탭을 켜 주세요.", 13, Ui.SUB, false);
        sub.setPadding(0, dp(4), 0, dp(10));
        c.addView(sub);
        LinearLayout btns = new LinearLayout(this);
        btns.setOrientation(LinearLayout.HORIZONTAL);
        TextView open = pill("설정 열기", 0xFFFFFFFF, Ui.ACCENT);
        open.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                openAccessibility();
            }
        });
        btns.addView(open);
        TextView grey = pill("켜지지 않을 때", Ui.TEXT, Ui.CARD2);
        grey.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                restrictedHelp();
            }
        });
        LinearLayout.LayoutParams gl = wrap();
        gl.leftMargin = dp(8);
        btns.addView(grey, gl);
        c.addView(btns);
        LinearLayout.LayoutParams lp = matchWrap();
        lp.topMargin = dp(4);
        lp.bottomMargin = dp(8);
        page.addView(c, lp);
    }

    private void openAccessibility() {
        try {
            startActivity(new Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS));
        } catch (Exception e) {
            startActivity(new Intent(Settings.ACTION_SETTINGS));
        }
    }

    private void restrictedHelp() {
        dialog().setTitle("스위치가 켜지지 않을 때")
                .setMessage("Play 스토어 밖에서 설치한 앱은 Android 13부터 접근성 권한이 잠겨 있습니다.\n\n"
                        + "1. 접근성 설정에서 오토탭을 한 번 누릅니다 (안내창이 뜹니다)\n"
                        + "2. '앱 정보 열기'를 누릅니다\n"
                        + "3. 오른쪽 위 ⋮ → '제한된 설정 허용'\n"
                        + "4. 접근성 설정에서 다시 오토탭을 켭니다")
                .setPositiveButton("앱 정보 열기", new DialogInterface.OnClickListener() {
                    @Override
                    public void onClick(DialogInterface d, int w) {
                        startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                                Uri.parse("package:" + getPackageName())));
                    }
                })
                .setNegativeButton("닫기", null)
                .show();
    }

    // ============================================================ list building blocks

    private LinearLayout.LayoutParams matchWrap() {
        return new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
    }

    private LinearLayout.LayoutParams wrap() {
        return new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
    }

    private AlertDialog.Builder dialog() {
        return new AlertDialog.Builder(this, android.R.style.Theme_Material_Dialog_Alert);
    }

    private void header(String title, String trailing) {
        LinearLayout row = new LinearLayout(this);
        row.setOrientation(LinearLayout.HORIZONTAL);
        row.setPadding(dp(4), dp(18), dp(4), dp(8));
        row.addView(Ui.text(this, title, 13, Ui.SUB, true),
                new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1));
        if (trailing != null) row.addView(Ui.text(this, trailing, 13, Ui.SUB, false));
        page.addView(row, matchWrap());
    }

    private void note(String s) {
        TextView t = Ui.text(this, s, 12, 0xFF6C6E75, false);
        t.setPadding(dp(4), dp(8), dp(4), 0);
        t.setLineSpacing(dp(2), 1f);
        page.addView(t, matchWrap());
    }

    /** A rounded card that holds rows separated by thin lines. */
    private LinearLayout group() {
        LinearLayout c = new LinearLayout(this);
        c.setOrientation(LinearLayout.VERTICAL);
        c.setBackground(Ui.round(Ui.CARD, dp(14)));
        page.addView(c, matchWrap());
        return c;
    }

    private void addRow(LinearLayout group, View row) {
        if (group.getChildCount() > 0) {
            View d = new View(this);
            d.setBackgroundColor(Ui.STROKE);
            LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, Math.max(1, dp(0.7f)));
            lp.leftMargin = dp(16);
            group.addView(d, lp);
        }
        group.addView(row, matchWrap());
    }

    private LinearLayout rowBase() {
        LinearLayout row = new LinearLayout(this);
        row.setOrientation(LinearLayout.HORIZONTAL);
        row.setGravity(Gravity.CENTER_VERTICAL);
        row.setPadding(dp(16), dp(13), dp(12), dp(13));
        row.setMinimumHeight(dp(52));
        return row;
    }

    private LinearLayout titles(String title, String sub, int titleColor) {
        LinearLayout col = new LinearLayout(this);
        col.setOrientation(LinearLayout.VERTICAL);
        TextView t = Ui.text(this, title, 15, titleColor, false);
        t.setSingleLine(true);
        t.setEllipsize(TextUtils.TruncateAt.END);
        col.addView(t);
        if (sub != null) {
            TextView s = Ui.text(this, sub, 12, Ui.SUB, false);
            s.setPadding(0, dp(2), dp(8), 0);
            col.addView(s);
        }
        return col;
    }

    /** title (+ sub) ...... value  › */
    private View valueRow(String title, String sub, String value, View.OnClickListener l) {
        LinearLayout row = rowBase();
        row.addView(titles(title, sub, Ui.TEXT), new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1));
        if (value != null) row.addView(Ui.text(this, value, 14, Ui.SUB, false));
        if (l != null) {
            IconView chev = new IconView(this, IconView.CHEVRON);
            chev.setIconColor(0xFF5A5C63).setIconScale(0.6f);
            row.addView(chev, new LinearLayout.LayoutParams(dp(20), dp(20)));
            row.setBackground(Ui.ripple(Ui.round(0x00000000, dp(14))));
            row.setOnClickListener(l);
        }
        return row;
    }

    private View actionRow(String title, int color, View.OnClickListener l) {
        LinearLayout row = rowBase();
        row.addView(titles(title, null, color), new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1));
        row.setBackground(Ui.ripple(Ui.round(0x00000000, dp(14))));
        row.setOnClickListener(l);
        return row;
    }

    private View switchRow(String title, String sub, boolean checked, CompoundButton.OnCheckedChangeListener l) {
        LinearLayout row = rowBase();
        row.addView(titles(title, sub, Ui.TEXT), new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1));
        final Switch sw = new Switch(this);
        sw.setChecked(checked);
        int[][] states = {{android.R.attr.state_checked}, {}};
        sw.setThumbTintList(new ColorStateList(states, new int[]{0xFFFFFFFF, 0xFFB0B2B8}));
        sw.setTrackTintList(new ColorStateList(states, new int[]{Ui.ACCENT, 0xFF3A3B40}));
        sw.setOnCheckedChangeListener(l);
        row.addView(sw);
        row.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                sw.toggle();
            }
        });
        return row;
    }

    private View flagRow(String title, String sub, final String key, boolean def, final Runnable after) {
        return switchRow(title, sub, Prefs.flag(this, key, def), new CompoundButton.OnCheckedChangeListener() {
            @Override
            public void onCheckedChanged(CompoundButton b, boolean on) {
                Prefs.sp(MainActivity.this).edit().putBoolean(key, on).apply();
                if (after != null) after.run();
            }
        });
    }

    // ============================================================ number picking

    private static String format(int v, int fmt) {
        switch (fmt) {
            case FMT_TIMES:
                return Ui.formatTimes(v);
            case FMT_SPEED: {
                String s = String.format(Locale.US, "%.2f", v / 100f);
                while (s.endsWith("0")) s = s.substring(0, s.length() - 1);
                if (s.endsWith(".")) s = s.substring(0, s.length() - 1);
                return s + "배";
            }
            case FMT_PCT:
                return v + "%";
            case FMT_SEC:
                return v == 0 ? "끄기" : v + "초";
            case FMT_MIN:
                return v == 0 ? "끄기" : v + "분";
            default:
                return Ui.formatMs(v);
        }
    }

    private static String unit(int fmt) {
        switch (fmt) {
            case FMT_TIMES:
                return "횟수 · 0은 무한 반복";
            case FMT_SPEED:
                return "퍼센트 · 100이 원래 속도";
            case FMT_PCT:
                return "퍼센트";
            case FMT_SEC:
                return "초 · 0은 끄기";
            case FMT_MIN:
                return "분 · 0은 끄기";
            default:
                return "밀리초 · 1000이 1초";
        }
    }

    public interface IntSink {
        void set(int v);
    }

    /** Single-choice list of presets plus a "직접 입력" entry. */
    private void pickInt(String title, int cur, final int[] presets, final int fmt, final int min, final int max,
                         final IntSink sink) {
        final String[] labels = new String[presets.length + 1];
        int checked = -1;
        for (int i = 0; i < presets.length; i++) {
            labels[i] = format(presets[i], fmt);
            if (presets[i] == cur) checked = i;
        }
        labels[presets.length] = checked < 0 ? "직접 입력 (현재 " + format(cur, fmt) + ")" : "직접 입력";
        if (checked < 0) checked = presets.length;
        final int now = cur;
        dialog().setTitle(title)
                .setSingleChoiceItems(labels, checked, new DialogInterface.OnClickListener() {
                    @Override
                    public void onClick(DialogInterface d, int which) {
                        d.dismiss();
                        if (which < presets.length) sink.set(presets[which]);
                        else customInt(now, fmt, min, max, sink);
                    }
                })
                .setNegativeButton("취소", null)
                .show();
    }

    private void customInt(int cur, int fmt, final int min, final int max, final IntSink sink) {
        final EditText et = new EditText(this);
        et.setInputType(InputType.TYPE_CLASS_NUMBER);
        et.setTextColor(Ui.TEXT);
        et.setBackgroundTintList(ColorStateList.valueOf(Ui.ACCENT));
        et.setText(String.valueOf(cur));
        et.setSelectAllOnFocus(true);
        FrameLayout wrap = new FrameLayout(this);
        wrap.setPadding(dp(20), dp(8), dp(20), 0);
        wrap.addView(et);
        dialog().setTitle("직접 입력")
                .setMessage(unit(fmt) + " (" + min + "–" + max + ")")
                .setView(wrap)
                .setPositiveButton("확인", new DialogInterface.OnClickListener() {
                    @Override
                    public void onClick(DialogInterface d, int w) {
                        try {
                            long v = Long.parseLong(et.getText().toString().trim());
                            sink.set((int) Math.max(min, Math.min(max, v)));
                        } catch (NumberFormatException ignored) {
                        }
                    }
                })
                .setNegativeButton("취소", null)
                .show();
        et.requestFocus();
    }

    /** A value row bound to an int preference. */
    private View prefRow(final String title, String sub, final String key, final int[] presets, final int fmt,
                         final int min, final int max, final Runnable after) {
        return valueRow(title, sub, format(Prefs.getInt(this, key), fmt), new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                pickInt(title, Prefs.getInt(MainActivity.this, key), presets, fmt, min, max, new IntSink() {
                    @Override
                    public void set(int val) {
                        Prefs.putInt(MainActivity.this, key, val);
                        if (after != null) after.run();
                        rebuild();
                    }
                });
            }
        });
    }

    // ============================================================ tab: macros

    private void macroTab() {
        final List<Macro> list = Macro.loadAll(this);
        if (!Shz.ready() && Prefs.flag(this, Prefs.USE_SHIZUKU, true)) {
            LinearLayout tip = group();
            addRow(tip, valueRow("녹화 중 입력이 튀나요?", "Shizuku를 연결하면 녹화 중에도 평소와 똑같이 조작됩니다",
                    null, new View.OnClickListener() {
                        @Override
                        public void onClick(View v) {
                            switchTab(TAB_SETTINGS);
                        }
                    }));
        }
        header("저장된 매크로", list.isEmpty() ? null : String.valueOf(list.size()));
        if (list.isEmpty()) {
            LinearLayout c = group();
            c.setGravity(Gravity.CENTER_HORIZONTAL);
            c.setPadding(dp(20), dp(28), dp(20), dp(28));
            TextView t = Ui.text(this, "아직 매크로가 없습니다", 15, Ui.TEXT, true);
            t.setGravity(Gravity.CENTER);
            c.addView(t, matchWrap());
            TextView s = Ui.text(this, "플로팅 메뉴의 ● 로 녹화를 시작하고 ■ 로 끝내면 여기에 저장됩니다.", 13, Ui.SUB, false);
            s.setGravity(Gravity.CENTER);
            s.setPadding(0, dp(6), 0, 0);
            c.addView(s, matchWrap());
            return;
        }
        Macro active = Macro.findActive(this, list);
        SimpleDateFormat fmt = new SimpleDateFormat("M.d HH:mm", Locale.KOREA);
        LinearLayout g = group();
        for (int i = list.size() - 1; i >= 0; i--) {
            Macro m = list.get(i);
            addRow(g, macroRow(m, active != null && active.id.equals(m.id), fmt));
        }
        note("눌러서 ▶ 로 재생할 매크로를 고릅니다. 플로팅 메뉴의 상태 글자를 눌러도 바꿀 수 있습니다.");
    }

    private View macroRow(final Macro m, boolean on, SimpleDateFormat fmt) {
        LinearLayout row = rowBase();
        row.setPadding(dp(14), dp(12), dp(4), dp(12));
        row.setBackground(Ui.ripple(Ui.round(0x00000000, dp(14))));
        row.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                Prefs.setActiveMacro(MainActivity.this, m.id);
                notifyService();
                rebuild();
            }
        });

        FrameLayout mark = new FrameLayout(this);
        if (on) {
            IconView ic = new IconView(this, IconView.CHECK);
            ic.setIconColor(Ui.ACCENT).setIconScale(0.7f);
            mark.addView(ic, new FrameLayout.LayoutParams(dp(20), dp(20), Gravity.CENTER));
        }
        row.addView(mark, new LinearLayout.LayoutParams(dp(24), dp(24)));

        StringBuilder meta = new StringBuilder();
        meta.append("동작 ").append(m.gestures.size()).append("개 · ").append(Ui.formatMs(m.totalDuration()));
        if (m.repeat != 0 || m.speed != 100) {
            meta.append(" · ").append(Ui.formatTimes(m.repeat));
            if (m.speed != 100) meta.append(" · ").append(format(m.speed, FMT_SPEED));
        }
        if (m.appLabel != null) meta.append(" · ").append(m.appLabel);
        meta.append(" · ").append(fmt.format(new Date(m.created)));
        LinearLayout col = titles(m.name, meta.toString(), Ui.TEXT);
        col.setPadding(dp(10), 0, 0, 0);
        row.addView(col, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1));

        final IconView more = new IconView(this, IconView.MORE);
        more.setIconColor(Ui.SUB).setIconScale(0.55f);
        more.setBackground(Ui.ripple(Ui.oval(0x00000000)));
        more.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                macroMenu(more, m);
            }
        });
        row.addView(more, new LinearLayout.LayoutParams(dp(40), dp(40)));
        return row;
    }

    private void macroMenu(View anchor, final Macro m) {
        PopupMenu pm = new PopupMenu(this, anchor);
        Menu menu = pm.getMenu();
        menu.add(0, 5, 0, "편집");
        menu.add(0, 1, 0, "재생 설정");
        menu.add(0, 2, 1, "이름 변경");
        menu.add(0, 3, 2, "복제");
        menu.add(0, 4, 3, "삭제");
        pm.setOnMenuItemClickListener(new PopupMenu.OnMenuItemClickListener() {
            @Override
            public boolean onMenuItemClick(MenuItem item) {
                switch (item.getItemId()) {
                    case 5:
                        startActivity(new Intent(MainActivity.this, EditorActivity.class)
                                .putExtra(EditorActivity.EXTRA_ID, m.id));
                        break;
                    case 1:
                        macroSettings(m);
                        break;
                    case 2:
                        rename(m);
                        break;
                    case 3:
                        duplicate(m);
                        break;
                    case 4:
                        delete(m);
                        break;
                }
                return true;
            }
        });
        pm.show();
    }

    private interface MacroEdit {
        void apply(Macro m);
    }

    private void editMacro(String id, MacroEdit e) {
        List<Macro> list = Macro.loadAll(this);
        for (Macro x : list) if (x.id.equals(id)) e.apply(x);
        Macro.saveAll(this, list);
        notifyService();
        rebuild();
    }

    private void macroSettings(final Macro m) {
        final String[] items = {
                "반복 횟수: " + format(m.repeat, FMT_TIMES),
                "재생 속도: " + format(m.speed, FMT_SPEED),
                "반복 사이 대기: " + format(m.loopDelay, FMT_MS)
        };
        dialog().setTitle(m.name)
                .setItems(items, new DialogInterface.OnClickListener() {
                    @Override
                    public void onClick(DialogInterface d, int which) {
                        if (which == 0) {
                            pickInt("반복 횟수", m.repeat, new int[]{1, 2, 3, 5, 10, 20, 50, 100, 0}, FMT_TIMES, 0, 100000,
                                    new IntSink() {
                                        @Override
                                        public void set(final int v) {
                                            editMacro(m.id, new MacroEdit() {
                                                @Override
                                                public void apply(Macro x) {
                                                    x.repeat = v;
                                                }
                                            });
                                        }
                                    });
                        } else if (which == 1) {
                            pickInt("재생 속도", m.speed, new int[]{25, 50, 75, 100, 125, 150, 200, 300, 400, 500}, FMT_SPEED, 10, 500,
                                    new IntSink() {
                                        @Override
                                        public void set(final int v) {
                                            editMacro(m.id, new MacroEdit() {
                                                @Override
                                                public void apply(Macro x) {
                                                    x.speed = v;
                                                }
                                            });
                                        }
                                    });
                        } else {
                            pickInt("반복 사이 대기", m.loopDelay, new int[]{0, 100, 300, 500, 1000, 2000, 5000, 10000},
                                    FMT_MS, 0, 600000, new IntSink() {
                                        @Override
                                        public void set(final int v) {
                                            editMacro(m.id, new MacroEdit() {
                                                @Override
                                                public void apply(Macro x) {
                                                    x.loopDelay = v;
                                                }
                                            });
                                        }
                                    });
                        }
                    }
                })
                .setNegativeButton("닫기", null)
                .show();
    }

    private void rename(final Macro m) {
        final EditText et = new EditText(this);
        et.setText(m.name);
        et.setSelectAllOnFocus(true);
        et.setSingleLine(true);
        et.setTextColor(Ui.TEXT);
        et.setBackgroundTintList(ColorStateList.valueOf(Ui.ACCENT));
        FrameLayout wrap = new FrameLayout(this);
        wrap.setPadding(dp(20), dp(8), dp(20), 0);
        wrap.addView(et);
        dialog().setTitle("이름 변경")
                .setView(wrap)
                .setPositiveButton("저장", new DialogInterface.OnClickListener() {
                    @Override
                    public void onClick(DialogInterface d, int w) {
                        final String n = et.getText().toString().trim();
                        if (n.isEmpty()) return;
                        editMacro(m.id, new MacroEdit() {
                            @Override
                            public void apply(Macro x) {
                                x.name = n;
                            }
                        });
                    }
                })
                .setNegativeButton("취소", null)
                .show();
        et.requestFocus();
    }

    private void duplicate(Macro m) {
        List<Macro> list = Macro.loadAll(this);
        Macro c = m.copy("m" + System.currentTimeMillis(), m.name + " 사본");
        c.created = System.currentTimeMillis();
        list.add(c);
        Macro.saveAll(this, list);
        notifyService();
        rebuild();
    }

    private void delete(final Macro m) {
        dialog().setTitle("'" + m.name + "'을(를) 삭제할까요?")
                .setMessage("삭제하면 되돌릴 수 없습니다.")
                .setPositiveButton("삭제", new DialogInterface.OnClickListener() {
                    @Override
                    public void onClick(DialogInterface d, int w) {
                        List<Macro> list = Macro.loadAll(MainActivity.this);
                        for (int i = list.size() - 1; i >= 0; i--) {
                            if (list.get(i).id.equals(m.id)) list.remove(i);
                        }
                        Macro.saveAll(MainActivity.this, list);
                        notifyService();
                        rebuild();
                    }
                })
                .setNegativeButton("취소", null)
                .show();
    }

    private void notifyService() {
        TapService s = TapService.get();
        if (s != null) s.refresh();
    }

    // ============================================================ tab: auto click

    private void autoTab() {
        header("클릭", null);
        LinearLayout g = group();
        addRow(g, prefRow("클릭 간격", null, Prefs.AC_INTERVAL,
                new int[]{10, 20, 50, 100, 200, 300, 500, 1000, 2000, 5000, 10000}, FMT_MS, 1, 3600000, null));
        addRow(g, prefRow("반복 횟수", "모든 타겟을 한 번씩 누르면 1회", Prefs.AC_CYCLES,
                new int[]{1, 2, 3, 5, 10, 20, 50, 100, 500, 1000, 0}, FMT_TIMES, 0, 1000000, null));
        addRow(g, prefRow("누르는 시간", "길게 눌러야 하는 버튼이면 늘리세요", Prefs.AC_PRESS,
                new int[]{10, 30, 50, 100, 200, 500, 1000, 2000}, FMT_MS, 1, 10000, null));

        header("타겟", null);
        int n = Prefs.targets(this).size();
        LinearLayout t = group();
        addRow(t, valueRow("저장된 타겟", null, n + "개", null));
        addRow(t, actionRow("타겟 모두 삭제", Ui.RED, new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                TapService s = TapService.get();
                if (s != null) s.resetTargets();
                else Prefs.setTargets(MainActivity.this, new ArrayList<android.graphics.PointF>());
                Toast.makeText(MainActivity.this, "타겟을 모두 삭제했습니다", Toast.LENGTH_SHORT).show();
                rebuild();
            }
        }));
        note("플로팅 메뉴에서 ⇄ 로 오토클릭 모드로 바꾼 뒤 ＋ 로 타겟을 추가하고, 원하는 위치로 끌어다 놓으세요. 번호 순서대로 누릅니다.");
    }

    // ============================================================ tab: settings

    private void settingsTab() {
        final Runnable barChanged = new Runnable() {
            @Override
            public void run() {
                TapService s = TapService.get();
                if (s != null) s.rebuildBar();
            }
        };

        header("녹화", null);
        LinearLayout rec = group();
        addRow(rec, shizukuRow());
        addRow(rec, flagRow("Shizuku로 녹화", "연결돼 있으면 화면을 가로채지 않고 녹화합니다",
                Prefs.USE_SHIZUKU, true, null));
        addRow(rec, switchRow("실시간 입력", "Shizuku가 없을 때, 녹화하면서 바로 앱에 입력을 넘깁니다",
                Prefs.liveForward(this), new CompoundButton.OnCheckedChangeListener() {
                    @Override
                    public void onCheckedChanged(CompoundButton b, boolean on) {
                        Prefs.sp(MainActivity.this).edit()
                                .putBoolean(Prefs.LIVE_FORWARD, on)
                                .putBoolean(Prefs.LIVE_BROKEN, false).apply();
                    }
                }));
        note("Shizuku 없이 녹화하면 투명한 막이 터치를 받아서 앱에 다시 넣어 주는 방식이라, 빠른 타이핑이나 연타에서 입력이 어긋날 수 있습니다.");

        header("재생 · 클릭", null);
        LinearLayout play = group();
        addRow(play, prefRow("시작 전 카운트다운", null, Prefs.COUNTDOWN,
                new int[]{0, 1, 2, 3, 5, 10}, FMT_SEC, 0, 60, null));
        addRow(play, prefRow("자동 정지", "설정한 시간이 지나면 멈춥니다", Prefs.AUTO_STOP,
                new int[]{0, 1, 5, 10, 30, 60, 120}, FMT_MIN, 0, 1440, null));
        addRow(play, flagRow("다른 앱에서는 멈춤", "녹화한 앱이 화면에서 사라지면 일시정지하고, 돌아오면 이어서 합니다",
                Prefs.APP_GUARD, true, null));
        addRow(play, flagRow("볼륨 ↓ 로 정지", null, Prefs.VOLUME_STOP, true, null));
        addRow(play, flagRow("터치 위치 표시", "재생·클릭하는 곳에 표시가 나타납니다", Prefs.SHOW_TOUCHES, true, null));

        header("플로팅 메뉴", null);
        LinearLayout bar = group();
        addRow(bar, prefRow("크기", null, Prefs.BAR_SIZE, new int[]{80, 90, 100, 115, 130}, FMT_PCT, 60, 160, barChanged));
        addRow(bar, prefRow("불투명도", null, Prefs.BAR_ALPHA, new int[]{40, 60, 80, 100}, FMT_PCT, 30, 100, barChanged));
        addRow(bar, flagRow("버튼 진동", null, Prefs.HAPTICS, true, barChanged));

        header("권한", null);
        LinearLayout perm = group();
        addRow(perm, valueRow("접근성", null, TapService.get() != null ? "켜짐" : "꺼짐", new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                openAccessibility();
            }
        }));
        addRow(perm, valueRow("앱 정보", null, null, new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                        Uri.parse("package:" + getPackageName())));
            }
        }));

        header("정보", null);
        LinearLayout info = group();
        addRow(info, valueRow("사용법", null, null, new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                usage();
            }
        }));
        addRow(info, valueRow("버전", null, "1.5.1", null));
        note("인터넷 권한이 없고, 모든 데이터는 이 기기에만 저장됩니다.");
    }

    private View shizukuRow() {
        final int st = Shz.status(this);
        String value = st == Shz.READY ? "연결됨" : st == Shz.NO_PERMISSION ? "권한 필요"
                : st == Shz.NOT_RUNNING ? "실행 안 됨" : "설치 안 됨";
        return valueRow("Shizuku", "녹화 중에도 평소처럼 조작하려면 필요합니다", value, new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                switch (st) {
                    case Shz.READY:
                        Toast.makeText(MainActivity.this, "Shizuku 연결됨", Toast.LENGTH_SHORT).show();
                        break;
                    case Shz.NO_PERMISSION:
                        if (!Shz.requestPermission()) shizukuGuide();
                        break;
                    default:
                        shizukuGuide();
                        break;
                }
            }
        });
    }

    private void shizukuGuide() {
        final boolean installed = Shz.installed(this);
        dialog().setTitle("Shizuku 연결")
                .setMessage("Shizuku는 오토탭이 화면 위를 막지 않고 터치를 기록할 수 있게 해 주는 무료 앱입니다.\n\n"
                        + "1. Play 스토어에서 Shizuku 설치\n"
                        + "2. 설정 → 휴대전화 정보 → 빌드번호 7번 눌러 개발자 옵션 켜기\n"
                        + "3. 개발자 옵션 → 무선 디버깅 켜기\n"
                        + "4. Shizuku 앱 → '무선 디버깅으로 시작' → 페어링 후 시작\n"
                        + "5. 오토탭으로 돌아와 'Shizuku' 를 눌러 권한 허용\n\n"
                        + "휴대폰을 재부팅하면 4번을 다시 해야 합니다.")
                .setPositiveButton(installed ? "Shizuku 열기" : "Play 스토어", new DialogInterface.OnClickListener() {
                    @Override
                    public void onClick(DialogInterface d, int w) {
                        Intent i = installed ? getPackageManager().getLaunchIntentForPackage(Shz.MANAGER) : null;
                        if (i == null) {
                            i = new Intent(Intent.ACTION_VIEW, Uri.parse("market://details?id=" + Shz.MANAGER));
                        }
                        try {
                            startActivity(i);
                        } catch (Exception e) {
                            startActivity(new Intent(Intent.ACTION_VIEW,
                                    Uri.parse("https://play.google.com/store/apps/details?id=" + Shz.MANAGER)));
                        }
                    }
                })
                .setNegativeButton("닫기", null)
                .show();
    }

    private void usage() {
        dialog().setTitle("사용법")
                .setMessage("매크로\n"
                        + "• ● 를 누르면 녹화가 시작됩니다. 평소처럼 조작한 뒤 ■ 로 끝내면 저장됩니다.\n"
                        + "• ▶ 를 누르면 녹화한 순서와 타이밍 그대로 재생합니다.\n"
                        + "• 매크로별 반복 횟수와 속도는 매크로 탭의 ⋮ → 재생 설정에서 바꿉니다.\n"
                        + "• ⋮ → 편집에서 잘못 누른 동작을 지우거나 대기 시간을 바꿀 수 있습니다.\n"
                        + "• 녹화한 앱이 화면에서 사라지면(전화, 알림창, 다른 앱) 재생이 잠시 멈추고, 돌아오면 이어서 합니다.\n\n"
                        + "오토클릭\n"
                        + "• ⇄ 로 모드를 바꾸고 ＋ 로 타겟을 추가합니다.\n"
                        + "• 타겟을 원하는 위치에 놓고 ▶ 를 누르면 번호 순서대로 누릅니다.\n\n"
                        + "플로팅 메뉴\n"
                        + "• 맨 위 손잡이를 끌면 옮겨지고, 놓으면 가까운 가장자리에 붙습니다.\n"
                        + "• 손잡이를 한 번 누르면 접힙니다.\n"
                        + "• 재생할 위치에 메뉴가 겹치지 않게 두세요.\n\n"
                        + "온라인 게임에서는 매크로 사용이 제재 대상일 수 있습니다.")
                .setPositiveButton("확인", null)
                .show();
    }
}
