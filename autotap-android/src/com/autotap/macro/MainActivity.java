package com.autotap.macro;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.DialogInterface;
import android.content.Intent;
import android.content.res.ColorStateList;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.text.InputType;
import android.text.TextUtils;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.Switch;
import android.widget.TextView;
import android.widget.Toast;

import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.List;
import java.util.Locale;

public class MainActivity extends Activity {

    private static final int FMT_TIMES = 0, FMT_MS = 1, FMT_SPEED = 2;

    private LinearLayout content;
    private final Handler h = new Handler(Looper.getMainLooper());

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        getWindow().setStatusBarColor(Ui.BG);
        getWindow().setNavigationBarColor(Ui.BG);
        ScrollView sv = new ScrollView(this);
        sv.setBackgroundColor(Ui.BG);
        sv.setFillViewport(true);
        content = new LinearLayout(this);
        content.setOrientation(LinearLayout.VERTICAL);
        content.setPadding(dp(18), dp(22), dp(18), dp(32));
        sv.addView(content, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        setContentView(sv);
    }

    @Override
    protected void onResume() {
        super.onResume();
        rebuild();
        // the service may connect a moment after returning from system settings
        if (TapService.get() == null) {
            h.postDelayed(new Runnable() {
                @Override
                public void run() {
                    if (!isFinishing()) rebuild();
                }
            }, 900);
        }
    }

    private int dp(float v) {
        return Ui.dp(this, v);
    }

    private void rebuild() {
        content.removeAllViews();
        header();
        hero();
        macros();
        macroSettings();
        autoSettings();
        extras();
        help();
        TextView foot = Ui.text(this, "인터넷 권한 없음 · 모든 데이터는 이 기기에만 저장돼요 · v1.2", 11, 0xFF5D6575, false);
        foot.setGravity(Gravity.CENTER);
        foot.setPadding(0, dp(18), 0, 0);
        content.addView(foot, matchWrap());
    }

    // ============================================================ building blocks

    private LinearLayout.LayoutParams matchWrap() {
        return new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
    }

    private LinearLayout card() {
        LinearLayout c = new LinearLayout(this);
        c.setOrientation(LinearLayout.VERTICAL);
        c.setBackground(Ui.roundStroke(Ui.CARD, dp(18), Ui.STROKE, dp(1)));
        c.setPadding(dp(16), dp(6), dp(16), dp(6));
        LinearLayout.LayoutParams lp = matchWrap();
        lp.bottomMargin = dp(12);
        content.addView(c, lp);
        return c;
    }

    private void section(String title, String trailing) {
        LinearLayout row = new LinearLayout(this);
        row.setOrientation(LinearLayout.HORIZONTAL);
        row.setGravity(Gravity.CENTER_VERTICAL);
        row.setPadding(dp(4), dp(14), dp(4), dp(8));
        TextView t = Ui.text(this, title, 15, Ui.TEXT, true);
        row.addView(t, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1));
        if (trailing != null) row.addView(Ui.text(this, trailing, 12, Ui.SUB, false));
        content.addView(row, matchWrap());
    }

    private TextView button(String label, GradientDrawable bg, int textColor, View.OnClickListener l) {
        TextView b = Ui.text(this, label, 15, textColor, true);
        b.setGravity(Gravity.CENTER);
        b.setPadding(dp(16), dp(13), dp(16), dp(13));
        b.setBackground(Ui.ripple(bg));
        b.setOnClickListener(l);
        return b;
    }

    private TextView chip(String label, int fg, int bg) {
        TextView t = Ui.text(this, label, 11, fg, true);
        t.setPadding(dp(9), dp(3), dp(9), dp(3));
        t.setBackground(Ui.round(bg, dp(10)));
        return t;
    }

    private void divider(LinearLayout parent) {
        View d = new View(this);
        d.setBackgroundColor(Ui.STROKE);
        parent.addView(d, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, Math.max(1, dp(0.7f))));
    }

    private AlertDialog.Builder dialog() {
        return new AlertDialog.Builder(this, android.R.style.Theme_Material_Dialog_Alert);
    }

    // ============================================================ header + hero

    private void header() {
        LinearLayout row = new LinearLayout(this);
        row.setOrientation(LinearLayout.HORIZONTAL);
        row.setGravity(Gravity.CENTER_VERTICAL);
        row.setPadding(dp(2), 0, 0, dp(16));

        IconView logo = new IconView(this, IconView.TARGET);
        logo.setIconScale(0.58f);
        logo.setBackground(Ui.gradient(Ui.ACCENT, Ui.ACCENT2, dp(14)));
        row.addView(logo, new LinearLayout.LayoutParams(dp(46), dp(46)));

        LinearLayout col = new LinearLayout(this);
        col.setOrientation(LinearLayout.VERTICAL);
        col.setPadding(dp(12), 0, 0, 0);
        col.addView(Ui.text(this, "오토탭", 24, Ui.TEXT, true));
        col.addView(Ui.text(this, "녹화 매크로 · 오토클릭", 13, Ui.SUB, false));
        row.addView(col);
        content.addView(row, matchWrap());
    }

    private void hero() {
        final TapService svc = TapService.get();
        LinearLayout c = new LinearLayout(this);
        c.setOrientation(LinearLayout.VERTICAL);
        c.setPadding(dp(18), dp(18), dp(18), dp(18));
        LinearLayout.LayoutParams lp = matchWrap();
        lp.bottomMargin = dp(6);

        if (svc == null) {
            c.setBackground(Ui.roundStroke(Ui.CARD, dp(20), 0x66FFB547, dp(1)));
            c.addView(chip("설정 필요", 0xFF1A1300, Ui.AMBER), wrap());
            TextView t = Ui.text(this, "접근성 권한을 켜 주세요", 19, Ui.TEXT, true);
            t.setPadding(0, dp(10), 0, dp(4));
            c.addView(t);
            c.addView(Ui.text(this, "오토탭이 화면을 대신 터치하려면 접근성 권한이 필요해요. 화면 내용은 읽지 않아요.", 13, Ui.SUB, false));
            String[] steps = {
                    "아래 버튼으로 접근성 설정 열기",
                    "'설치된 앱'(또는 '다운로드한 앱')에서 오토탭 선택",
                    "사용 스위치 켜기 → 허용"
            };
            for (int i = 0; i < steps.length; i++) c.addView(step(i + 1, steps[i]));
            TextView open = button("접근성 설정 열기", Ui.gradient(Ui.ACCENT, Ui.ACCENT2, dp(14)), 0xFFFFFFFF,
                    new View.OnClickListener() {
                        @Override
                        public void onClick(View v) {
                            try {
                                startActivity(new Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS));
                            } catch (Exception e) {
                                startActivity(new Intent(Settings.ACTION_SETTINGS));
                            }
                        }
                    });
            LinearLayout.LayoutParams bp = matchWrap();
            bp.topMargin = dp(14);
            c.addView(open, bp);
            TextView help = Ui.text(this, "스위치가 회색이라 안 켜지나요?", 13, 0xFFB7A6FF, true);
            help.setGravity(Gravity.CENTER);
            help.setPadding(0, dp(12), 0, 0);
            help.setOnClickListener(new View.OnClickListener() {
                @Override
                public void onClick(View v) {
                    restrictedHelp();
                }
            });
            c.addView(help, matchWrap());
        } else {
            c.setBackground(Ui.gradient(0xFF5B3FE0, 0xFF3A74F0, dp(20)));
            c.addView(chip("● 실행 중", 0xFF06321B, Ui.GREEN), wrap());
            TextView t = Ui.text(this, "준비 완료!", 21, 0xFFFFFFFF, true);
            t.setPadding(0, dp(10), 0, dp(4));
            c.addView(t);
            c.addView(Ui.text(this, "어떤 앱에서든 화면 옆 메뉴바의 ● 로 바로 녹화하고 ▶ 로 재생하세요. ⇄ 를 누르면 오토클릭 모드로 바뀌어요.", 13, 0xDDFFFFFF, false));
            final boolean shown = svc.isBarShown();
            TextView b = button(shown ? "플로팅 메뉴 숨기기" : "플로팅 메뉴 열기",
                    Ui.round(shown ? 0x33FFFFFF : 0xFFFFFFFF, dp(14)), shown ? 0xFFFFFFFF : 0xFF3D2BB0,
                    new View.OnClickListener() {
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
            LinearLayout.LayoutParams bp = matchWrap();
            bp.topMargin = dp(16);
            c.addView(b, bp);
        }
        content.addView(c, lp);
    }

    private LinearLayout.LayoutParams wrap() {
        return new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
    }

    private View step(int n, String s) {
        LinearLayout row = new LinearLayout(this);
        row.setOrientation(LinearLayout.HORIZONTAL);
        row.setGravity(Gravity.CENTER_VERTICAL);
        row.setPadding(0, dp(10), 0, 0);
        TextView num = Ui.text(this, String.valueOf(n), 12, Ui.TEXT, true);
        num.setGravity(Gravity.CENTER);
        num.setBackground(Ui.oval(Ui.CARD2));
        row.addView(num, new LinearLayout.LayoutParams(dp(24), dp(24)));
        TextView t = Ui.text(this, s, 14, Ui.TEXT, false);
        t.setPadding(dp(10), 0, 0, 0);
        row.addView(t, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1));
        return row;
    }

    private void restrictedHelp() {
        dialog().setTitle("제한된 설정 풀기")
                .setMessage("플레이스토어 밖에서 설치한 앱은 안드로이드 13부터 접근성 권한이 잠겨 있을 수 있어요.\n\n"
                        + "1. 접근성 설정에서 오토탭을 한 번 눌러 보세요 (안내창이 떠요)\n"
                        + "2. 아래 '앱 정보 열기'를 누르세요\n"
                        + "3. 오른쪽 위 ⋮ 메뉴 → '제한된 설정 허용'\n"
                        + "4. 다시 접근성 설정에서 오토탭을 켜세요")
                .setPositiveButton("앱 정보 열기", new DialogInterface.OnClickListener() {
                    @Override
                    public void onClick(DialogInterface d, int w) {
                        Intent i = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                                Uri.parse("package:" + getPackageName()));
                        startActivity(i);
                    }
                })
                .setNegativeButton("닫기", null)
                .show();
    }

    // ============================================================ macro list

    private void macros() {
        final List<Macro> list = Macro.loadAll(this);
        section("내 매크로", list.isEmpty() ? null : list.size() + "개");
        if (list.isEmpty()) {
            LinearLayout c = card();
            c.setPadding(dp(18), dp(22), dp(18), dp(22));
            c.setGravity(Gravity.CENTER_HORIZONTAL);
            IconView ic = new IconView(this, IconView.REC);
            ic.setIconColor(Ui.RED).setIconScale(0.5f);
            ic.setBackground(Ui.oval(Ui.CARD2));
            c.addView(ic, new LinearLayout.LayoutParams(dp(44), dp(44)));
            TextView t = Ui.text(this, "아직 녹화한 매크로가 없어요", 15, Ui.TEXT, true);
            t.setPadding(0, dp(12), 0, dp(4));
            c.addView(t);
            TextView s = Ui.text(this, "화면 옆 메뉴바의 ● 를 누르고 원하는 동작을 한 뒤\n■ 를 누르면 여기에 저장돼요.", 13, Ui.SUB, false);
            s.setGravity(Gravity.CENTER);
            c.addView(s);
            return;
        }
        Macro active = Macro.findActive(this, list);
        SimpleDateFormat fmt = new SimpleDateFormat("M월 d일 HH:mm", Locale.KOREA);
        for (int i = list.size() - 1; i >= 0; i--) {
            final Macro m = list.get(i);
            boolean on = active != null && active.id.equals(m.id);
            content.addView(macroCard(m, on, fmt), cardLp());
        }
    }

    private LinearLayout.LayoutParams cardLp() {
        LinearLayout.LayoutParams lp = matchWrap();
        lp.bottomMargin = dp(10);
        return lp;
    }

    private View macroCard(final Macro m, boolean on, SimpleDateFormat fmt) {
        LinearLayout row = new LinearLayout(this);
        row.setOrientation(LinearLayout.HORIZONTAL);
        row.setGravity(Gravity.CENTER_VERTICAL);
        row.setPadding(dp(14), dp(14), dp(10), dp(14));
        row.setBackground(Ui.ripple(Ui.roundStroke(on ? 0xFF1D1A33 : Ui.CARD, dp(16),
                on ? Ui.ACCENT : Ui.STROKE, dp(on ? 1.5f : 1))));
        row.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                Prefs.setActiveMacro(MainActivity.this, m.id);
                notifyService();
                rebuild();
            }
        });

        // radio
        FrameLayout radio = new FrameLayout(this);
        GradientDrawable ring = Ui.oval(on ? Ui.ACCENT : 0x00000000);
        ring.setStroke(dp(2), on ? Ui.ACCENT : 0xFF4A5060);
        radio.setBackground(ring);
        if (on) {
            View dot = new View(this);
            dot.setBackground(Ui.oval(0xFFFFFFFF));
            FrameLayout.LayoutParams dl = new FrameLayout.LayoutParams(dp(8), dp(8), Gravity.CENTER);
            radio.addView(dot, dl);
        }
        row.addView(radio, new LinearLayout.LayoutParams(dp(22), dp(22)));

        LinearLayout col = new LinearLayout(this);
        col.setOrientation(LinearLayout.VERTICAL);
        col.setPadding(dp(12), 0, dp(8), 0);
        TextView name = Ui.text(this, m.name, 15, Ui.TEXT, true);
        name.setSingleLine(true);
        name.setEllipsize(TextUtils.TruncateAt.END);
        col.addView(name);
        String meta = "동작 " + m.gestures.size() + "개 · " + Ui.formatMs(m.totalDuration())
                + " · " + fmt.format(new Date(m.created));
        col.addView(Ui.text(this, meta, 12, Ui.SUB, false));
        if (on) {
            TextView sel = Ui.text(this, "▶ 버튼으로 재생할 매크로", 11, 0xFFB7A6FF, true);
            sel.setPadding(0, dp(3), 0, 0);
            col.addView(sel);
        }
        row.addView(col, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1));

        TextView edit = smallAction("이름", Ui.TEXT);
        edit.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                rename(m);
            }
        });
        row.addView(edit);
        TextView del = smallAction("삭제", 0xFFFF8A95);
        del.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                delete(m);
            }
        });
        LinearLayout.LayoutParams dlp = wrap();
        dlp.leftMargin = dp(6);
        row.addView(del, dlp);
        return row;
    }

    private TextView smallAction(String s, int color) {
        TextView t = Ui.text(this, s, 12, color, true);
        t.setPadding(dp(11), dp(7), dp(11), dp(7));
        t.setBackground(Ui.ripple(Ui.round(Ui.CARD2, dp(10))));
        return t;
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
        dialog().setTitle("이름 바꾸기")
                .setView(wrap)
                .setPositiveButton("저장", new DialogInterface.OnClickListener() {
                    @Override
                    public void onClick(DialogInterface d, int w) {
                        String n = et.getText().toString().trim();
                        if (n.isEmpty()) return;
                        List<Macro> list = Macro.loadAll(MainActivity.this);
                        for (Macro x : list) if (x.id.equals(m.id)) x.name = n;
                        Macro.saveAll(MainActivity.this, list);
                        notifyService();
                        rebuild();
                    }
                })
                .setNegativeButton("취소", null)
                .show();
        et.requestFocus();
    }

    private void delete(final Macro m) {
        dialog().setTitle("'" + m.name + "' 삭제")
                .setMessage("삭제한 매크로는 되돌릴 수 없어요.")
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

    // ============================================================ settings

    private void macroSettings() {
        section("매크로 재생", null);
        LinearLayout c = card();
        c.addView(stepper("반복 횟수", "녹화한 동작 전체를 몇 번 반복할지",
                Prefs.MACRO_REPEAT, new int[]{1, 2, 3, 5, 10, 20, 50, 100, 0}, FMT_TIMES, 0, 100000));
        divider(c);
        c.addView(stepper("재생 속도", "1배 = 녹화한 그대로의 속도",
                Prefs.MACRO_SPEED, new int[]{25, 50, 75, 100, 125, 150, 200, 300}, FMT_SPEED, 10, 500));
        divider(c);
        c.addView(stepper("반복 사이 쉬는 시간", "한 바퀴가 끝나고 다음 바퀴까지",
                Prefs.MACRO_LOOP_DELAY, new int[]{0, 100, 300, 500, 1000, 2000, 3000, 5000, 10000}, FMT_MS, 0, 600000));
    }

    private void autoSettings() {
        section("오토클릭", null);
        LinearLayout c = card();
        c.addView(stepper("클릭 간격", "한 번 클릭하고 다음 클릭까지",
                Prefs.AC_INTERVAL, new int[]{10, 20, 50, 100, 200, 300, 500, 1000, 2000, 5000, 10000}, FMT_MS, 1, 3600000));
        divider(c);
        c.addView(stepper("반복 횟수", "모든 타겟을 한 바퀴 = 1회",
                Prefs.AC_CYCLES, new int[]{1, 2, 3, 5, 10, 20, 50, 100, 500, 1000, 0}, FMT_TIMES, 0, 1000000));
        divider(c);
        c.addView(stepper("누르는 시간", "길게 누르기가 필요하면 늘리세요",
                Prefs.AC_PRESS, new int[]{10, 30, 50, 100, 200, 500, 1000, 2000}, FMT_MS, 1, 10000));
    }

    private void extras() {
        section("기타", null);
        LinearLayout c = card();

        c.addView(switchRow("녹화 중 실시간 전달",
                "녹화하면서 터치를 게임에 바로 넘겨줘요. 녹화가 이상할 때만 끄세요.",
                Prefs.liveForward(this), new android.widget.CompoundButton.OnCheckedChangeListener() {
                    @Override
                    public void onCheckedChanged(android.widget.CompoundButton b, boolean checked) {
                        Prefs.sp(MainActivity.this).edit()
                                .putBoolean(Prefs.LIVE_FORWARD, checked)
                                .putBoolean(Prefs.LIVE_BROKEN, false).apply();
                    }
                }));
        divider(c);
        c.addView(switchRow("터치 위치 표시", "재생·오토클릭 중 누르는 곳을 보여줘요",
                Prefs.showTouches(this), new android.widget.CompoundButton.OnCheckedChangeListener() {
                    @Override
                    public void onCheckedChanged(android.widget.CompoundButton b, boolean checked) {
                        Prefs.sp(MainActivity.this).edit().putBoolean(Prefs.SHOW_TOUCHES, checked).apply();
                    }
                }));
        divider(c);

        TextView reset = Ui.text(this, "오토클릭 타겟 모두 지우기", 15, 0xFFFF8A95, false);
        reset.setPadding(0, dp(14), 0, dp(14));
        reset.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                TapService s = TapService.get();
                if (s != null) s.resetTargets();
                else Prefs.setTargets(MainActivity.this, new java.util.ArrayList<android.graphics.PointF>());
                Toast.makeText(MainActivity.this, "타겟을 모두 지웠어요", Toast.LENGTH_SHORT).show();
            }
        });
        c.addView(reset, matchWrap());
    }

    private View switchRow(String title, String sub, boolean checked,
                           android.widget.CompoundButton.OnCheckedChangeListener l) {
        LinearLayout row = new LinearLayout(this);
        row.setOrientation(LinearLayout.HORIZONTAL);
        row.setGravity(Gravity.CENTER_VERTICAL);
        row.setPadding(0, dp(12), 0, dp(12));
        LinearLayout col = new LinearLayout(this);
        col.setOrientation(LinearLayout.VERTICAL);
        col.setPadding(0, 0, dp(10), 0);
        col.addView(Ui.text(this, title, 15, Ui.TEXT, false));
        col.addView(Ui.text(this, sub, 12, Ui.SUB, false));
        row.addView(col, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1));
        Switch sw = new Switch(this);
        sw.setChecked(checked);
        int[][] states = {{android.R.attr.state_checked}, {}};
        sw.setThumbTintList(new ColorStateList(states, new int[]{0xFFFFFFFF, 0xFFB0B6C2}));
        sw.setTrackTintList(new ColorStateList(states, new int[]{Ui.ACCENT, 0xFF3A3F4B}));
        sw.setOnCheckedChangeListener(l);
        row.addView(sw);
        return row;
    }

    private void help() {
        section("사용 방법", null);
        LinearLayout c = card();
        c.setPadding(dp(16), dp(10), dp(16), dp(14));
        helpBlock(c, "매크로 녹화하기", new String[]{
                "게임이나 앱을 켠 상태에서 화면 옆 메뉴바의 ● 를 누르면, 화면 테두리가 빨갛게 바뀌며 녹화가 시작돼요.",
                "반복하고 싶은 동작(탭, 길게 누르기, 스와이프, 두 손가락)을 평소처럼 하세요. 입력은 그대로 앱에 전달돼요.",
                "■ 를 누르면 저장돼요. ▶ 를 누르면 같은 순서, 같은 타이밍으로 따라 해요."
        });
        helpBlock(c, "오토클릭", new String[]{
                "메뉴바의 '매크로 ⇄' 를 눌러 오토클릭 모드로 바꾸세요.",
                "＋ 로 타겟을 추가하고, 누를 위치로 끌어다 놓으세요.",
                "▶ 를 누르면 번호 순서대로 클릭해요."
        });
        helpBlock(c, "알아 두면 좋아요", new String[]{
                "실행 중엔 볼륨 ↓ 키로도 바로 멈출 수 있어요.",
                "메뉴바 맨 위 손잡이(점 6개)를 끌면 위아래·좌우로 옮겨지고, 놓으면 가까운 가장자리에 붙어요. 한 번 누르면 작은 탭으로 접혀요.",
                "재생할 위치에 메뉴가 겹치지 않게 옮겨 두세요.",
                "녹화 중 입력은 실시간으로 게임에 전달돼요. 두 손가락을 거의 동시에 누르면 드물게 하나가 빠질 수 있어요.",
                "온라인 게임은 매크로 사용 시 제재될 수 있으니 주의하세요."
        });
    }

    private void helpBlock(LinearLayout c, String title, String[] lines) {
        TextView t = Ui.text(this, title, 14, Ui.TEXT, true);
        t.setPadding(0, dp(10), 0, dp(4));
        c.addView(t);
        for (int i = 0; i < lines.length; i++) {
            LinearLayout row = new LinearLayout(this);
            row.setOrientation(LinearLayout.HORIZONTAL);
            row.setPadding(0, dp(4), 0, 0);
            TextView n = Ui.text(this, (i + 1) + ".", 13, 0xFFB7A6FF, true);
            row.addView(n, new LinearLayout.LayoutParams(dp(20), ViewGroup.LayoutParams.WRAP_CONTENT));
            TextView l = Ui.text(this, lines[i], 13, Ui.SUB, false);
            l.setLineSpacing(dp(2), 1f);
            row.addView(l, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1));
            c.addView(row);
        }
    }

    // ============================================================ stepper control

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
            default:
                return Ui.formatMs(v);
        }
    }

    /** Sort key: for counts, 0 means "infinite" and sorts last. */
    private static long key(int v, int fmt) {
        return (fmt == FMT_TIMES && v == 0) ? Long.MAX_VALUE : v;
    }

    private View stepper(String title, String hint, final String prefKey, final int[] presets,
                         final int fmt, final int min, final int max) {
        LinearLayout row = new LinearLayout(this);
        row.setOrientation(LinearLayout.HORIZONTAL);
        row.setGravity(Gravity.CENTER_VERTICAL);
        row.setPadding(0, dp(12), 0, dp(12));

        LinearLayout col = new LinearLayout(this);
        col.setOrientation(LinearLayout.VERTICAL);
        col.addView(Ui.text(this, title, 15, Ui.TEXT, false));
        col.addView(Ui.text(this, hint, 12, Ui.SUB, false));
        row.addView(col, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1));

        final TextView value = Ui.text(this, format(Prefs.getInt(this, prefKey), fmt), 14, Ui.TEXT, true);
        value.setGravity(Gravity.CENTER);
        value.setTypeface(Typeface.create("sans-serif-medium", Typeface.BOLD));

        IconView minus = new IconView(this, IconView.MINUS);
        minus.setIconScale(0.5f);
        minus.setBackground(Ui.ripple(Ui.oval(Ui.CARD2)));
        minus.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                int cur = Prefs.getInt(MainActivity.this, prefKey);
                int best = cur;
                long bestKey = Long.MIN_VALUE;
                for (int p : presets) {
                    long k = key(p, fmt);
                    if (k < key(cur, fmt) && k > bestKey) {
                        bestKey = k;
                        best = p;
                    }
                }
                Prefs.putInt(MainActivity.this, prefKey, best);
                value.setText(format(best, fmt));
            }
        });
        IconView plus = new IconView(this, IconView.PLUS);
        plus.setIconScale(0.5f);
        plus.setBackground(Ui.ripple(Ui.oval(Ui.CARD2)));
        plus.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                int cur = Prefs.getInt(MainActivity.this, prefKey);
                int best = cur;
                long bestKey = Long.MAX_VALUE;
                boolean found = false;
                for (int p : presets) {
                    long k = key(p, fmt);
                    if (k > key(cur, fmt) && (!found || k < bestKey)) {
                        bestKey = k;
                        best = p;
                        found = true;
                    }
                }
                Prefs.putInt(MainActivity.this, prefKey, best);
                value.setText(format(best, fmt));
            }
        });
        value.setBackground(Ui.ripple(Ui.round(0x00000000, dp(10))));
        value.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                customValue(prefKey, fmt, min, max, value);
            }
        });

        row.addView(minus, new LinearLayout.LayoutParams(dp(34), dp(34)));
        row.addView(value, new LinearLayout.LayoutParams(dp(74), dp(34)));
        row.addView(plus, new LinearLayout.LayoutParams(dp(34), dp(34)));
        return row;
    }

    private void customValue(final String prefKey, final int fmt, final int min, final int max, final TextView value) {
        final EditText et = new EditText(this);
        et.setInputType(InputType.TYPE_CLASS_NUMBER);
        et.setTextColor(Ui.TEXT);
        et.setBackgroundTintList(ColorStateList.valueOf(Ui.ACCENT));
        int cur = Prefs.getInt(this, prefKey);
        et.setText(String.valueOf(cur));
        et.setSelectAllOnFocus(true);
        String unit = fmt == FMT_MS ? "밀리초(ms) 단위, 1000 = 1초"
                : fmt == FMT_SPEED ? "퍼센트 단위, 100 = 1배"
                : "횟수, 0 = 무한 반복";
        FrameLayout wrap = new FrameLayout(this);
        wrap.setPadding(dp(20), dp(8), dp(20), 0);
        wrap.addView(et);
        dialog().setTitle("직접 입력")
                .setMessage(unit + " (" + min + " ~ " + max + ")")
                .setView(wrap)
                .setPositiveButton("확인", new DialogInterface.OnClickListener() {
                    @Override
                    public void onClick(DialogInterface d, int w) {
                        try {
                            long v = Long.parseLong(et.getText().toString().trim());
                            int iv = (int) Math.max(min, Math.min(max, v));
                            Prefs.putInt(MainActivity.this, prefKey, iv);
                            value.setText(format(iv, fmt));
                        } catch (NumberFormatException ignored) {
                        }
                    }
                })
                .setNegativeButton("취소", null)
                .show();
    }
}
