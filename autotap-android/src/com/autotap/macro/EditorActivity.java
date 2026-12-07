package com.autotap.macro;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Context;
import android.content.DialogInterface;
import android.content.res.ColorStateList;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.Point;
import android.graphics.RectF;
import android.os.Bundle;
import android.text.InputType;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;

import org.json.JSONException;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/**
 * Edits a recorded macro after the fact: every gesture is a row with a small picture of where it
 * touched, and the pauses between gestures sit between the rows. Remove mistakes, change a pause,
 * or squeeze all long pauses at once. Changes are kept until "저장".
 */
public class EditorActivity extends Activity {

    public static final String EXTRA_ID = "id";
    private static final int MAX_ROWS = 400;

    private Macro m;
    private final List<String> undo = new ArrayList<>();
    private boolean dirty;
    private LinearLayout page;
    private ScrollView scroll;
    private TextView undoBtn;
    private float screenW, screenH;

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        String id = getIntent().getStringExtra(EXTRA_ID);
        for (Macro x : Macro.loadAll(this)) if (x.id.equals(id)) m = x;
        if (m == null) {
            finish();
            return;
        }
        if (b != null && b.getString("work") != null) {
            try {
                m = Macro.fromJson(new JSONObject(b.getString("work")));
                dirty = b.getBoolean("dirty");
            } catch (JSONException ignored) {
            }
        }
        Point p = new Point();
        ((WindowManager) getSystemService(WINDOW_SERVICE)).getDefaultDisplay().getRealSize(p);
        screenW = Math.min(p.x, p.y);
        screenH = Math.max(p.x, p.y);

        getWindow().setStatusBarColor(Ui.BG);
        getWindow().setNavigationBarColor(Ui.BG);
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(Ui.BG);

        LinearLayout top = new LinearLayout(this);
        top.setOrientation(LinearLayout.HORIZONTAL);
        top.setGravity(Gravity.CENTER_VERTICAL);
        top.setPadding(dp(8), dp(10), dp(12), dp(8));
        IconView back = new IconView(this, IconView.CHEVRON);
        back.setIconColor(Ui.TEXT).setIconScale(0.55f);
        back.setRotation(180);
        back.setBackground(Ui.ripple(Ui.oval(0x00000000)));
        back.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                onBackPressed();
            }
        });
        top.addView(back, new LinearLayout.LayoutParams(dp(40), dp(40)));
        TextView title = Ui.text(this, "편집", 20, Ui.TEXT, true);
        title.setPadding(dp(6), 0, 0, 0);
        top.addView(title, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1));
        undoBtn = pill("되돌리기", Ui.TEXT, Ui.CARD2);
        undoBtn.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                undo();
            }
        });
        top.addView(undoBtn);
        TextView save = pill("저장", 0xFFFFFFFF, Ui.ACCENT);
        save.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                save();
            }
        });
        LinearLayout.LayoutParams sl = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        sl.leftMargin = dp(8);
        top.addView(save, sl);
        root.addView(top);

        scroll = new ScrollView(this);
        page = new LinearLayout(this);
        page.setOrientation(LinearLayout.VERTICAL);
        page.setPadding(dp(16), dp(4), dp(16), dp(32));
        scroll.addView(page, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        root.addView(scroll, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1));
        setContentView(root);
        rebuild();
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        try {
            out.putString("work", m.toJson().toString());
            out.putBoolean("dirty", dirty);
        } catch (JSONException ignored) {
        }
    }

    private int dp(float v) {
        return Ui.dp(this, v);
    }

    private TextView pill(String s, int fg, int bg) {
        TextView t = Ui.text(this, s, 13, fg, true);
        t.setPadding(dp(14), dp(7), dp(14), dp(7));
        t.setBackground(Ui.ripple(Ui.round(bg, dp(16))));
        return t;
    }

    private AlertDialog.Builder dialog() {
        return new AlertDialog.Builder(this, android.R.style.Theme_Material_Dialog_Alert);
    }

    private LinearLayout.LayoutParams matchWrap() {
        return new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
    }

    // ============================================================ edits

    private void snapshot() {
        try {
            undo.add(m.toJson().toString());
            if (undo.size() > 30) undo.remove(0);
        } catch (JSONException ignored) {
        }
        dirty = true;
    }

    private void undo() {
        if (undo.isEmpty()) return;
        try {
            m = Macro.fromJson(new JSONObject(undo.remove(undo.size() - 1)));
        } catch (JSONException ignored) {
        }
        dirty = true;
        rebuild();
    }

    private void save() {
        List<Macro> list = Macro.loadAll(this);
        for (int i = 0; i < list.size(); i++) if (list.get(i).id.equals(m.id)) list.set(i, m);
        Macro.saveAll(this, list);
        TapService s = TapService.get();
        if (s != null) s.refresh();
        dirty = false;
        Toast.makeText(this, "저장했습니다", Toast.LENGTH_SHORT).show();
        finish();
    }

    @Override
    public void onBackPressed() {
        if (!dirty) {
            super.onBackPressed();
            return;
        }
        dialog().setTitle("바뀐 내용을 저장할까요?")
                .setPositiveButton("저장", new DialogInterface.OnClickListener() {
                    @Override
                    public void onClick(DialogInterface d, int w) {
                        save();
                    }
                })
                .setNegativeButton("저장 안 함", new DialogInterface.OnClickListener() {
                    @Override
                    public void onClick(DialogInterface d, int w) {
                        dirty = false;
                        finish();
                    }
                })
                .setNeutralButton("취소", null)
                .show();
    }

    // ============================================================ screen

    private void rebuild() {
        int y = scroll.getScrollY();
        page.removeAllViews();
        undoBtn.setAlpha(undo.isEmpty() ? 0.4f : 1f);

        TextView name = Ui.text(this, m.name, 15, Ui.TEXT, true);
        name.setPadding(dp(4), dp(6), dp(4), dp(2));
        page.addView(name);
        TextView sum = Ui.text(this, "동작 " + m.gestures.size() + "개 · 전체 " + Ui.formatMs(m.totalDuration()), 13, Ui.SUB, false);
        sum.setPadding(dp(4), 0, dp(4), dp(12));
        page.addView(sum);

        LinearLayout tools = group();
        addRow(tools, toolRow("긴 대기 줄이기", "쉬는 시간이 긴 구간을 한 번에 줄입니다", new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                compressDialog();
            }
        }));
        String app = m.pkg == null ? "모든 앱" : (m.appLabel != null ? m.appLabel : m.pkg);
        addRow(tools, valueRow("재생할 앱", m.pkg == null ? "어느 앱에서든 재생합니다" : "이 앱이 화면에 있을 때만 재생합니다",
                app, m.pkg == null ? null : new View.OnClickListener() {
                    @Override
                    public void onClick(View v) {
                        appDialog();
                    }
                }));

        TextView hdr = Ui.text(this, "동작 순서", 13, Ui.SUB, true);
        hdr.setPadding(dp(4), dp(18), dp(4), dp(8));
        page.addView(hdr);

        if (m.gestures.isEmpty()) {
            TextView t = Ui.text(this, "남은 동작이 없습니다", 14, Ui.SUB, false);
            t.setGravity(Gravity.CENTER);
            t.setPadding(0, dp(30), 0, dp(30));
            page.addView(t, matchWrap());
        }
        int n = Math.min(m.gestures.size(), MAX_ROWS);
        for (int i = 0; i < n; i++) {
            if (i > 0) page.addView(waitRow(i));
            page.addView(gestureRow(i));
        }
        if (m.gestures.size() > MAX_ROWS) {
            TextView more = Ui.text(this, "… 나머지 " + (m.gestures.size() - MAX_ROWS) + "개는 생략했습니다", 12, Ui.SUB, false);
            more.setPadding(dp(4), dp(10), 0, 0);
            page.addView(more);
        }
        scroll.scrollTo(0, y);
    }

    private LinearLayout group() {
        LinearLayout c = new LinearLayout(this);
        c.setOrientation(LinearLayout.VERTICAL);
        c.setBackground(Ui.round(Ui.CARD, dp(14)));
        page.addView(c, matchWrap());
        return c;
    }

    private void addRow(LinearLayout g, View row) {
        if (g.getChildCount() > 0) {
            View d = new View(this);
            d.setBackgroundColor(Ui.STROKE);
            LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, Math.max(1, dp(0.7f)));
            lp.leftMargin = dp(16);
            g.addView(d, lp);
        }
        g.addView(row, matchWrap());
    }

    private LinearLayout titles(String title, String sub) {
        LinearLayout col = new LinearLayout(this);
        col.setOrientation(LinearLayout.VERTICAL);
        col.addView(Ui.text(this, title, 15, Ui.TEXT, false));
        if (sub != null) {
            TextView s = Ui.text(this, sub, 12, Ui.SUB, false);
            s.setPadding(0, dp(2), dp(8), 0);
            col.addView(s);
        }
        return col;
    }

    private View toolRow(String title, String sub, View.OnClickListener l) {
        return valueRow(title, sub, null, l);
    }

    private View valueRow(String title, String sub, String value, View.OnClickListener l) {
        LinearLayout row = new LinearLayout(this);
        row.setGravity(Gravity.CENTER_VERTICAL);
        row.setPadding(dp(16), dp(13), dp(12), dp(13));
        row.addView(titles(title, sub), new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1));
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

    private View waitRow(final int i) {
        long w = m.waitBefore(i);
        LinearLayout row = new LinearLayout(this);
        row.setGravity(Gravity.CENTER_VERTICAL);
        row.setPadding(dp(30), dp(2), dp(8), dp(2));
        View line = new View(this);
        line.setBackgroundColor(Ui.STROKE);
        row.addView(line, new LinearLayout.LayoutParams(dp(2), dp(22)));
        boolean longWait = w >= 3000;
        TextView t = Ui.text(this, "대기 " + Ui.formatMs(w), 12, longWait ? Ui.AMBER : Ui.SUB, longWait);
        t.setPadding(dp(14), dp(4), dp(10), dp(4));
        t.setBackground(Ui.ripple(Ui.round(0x00000000, dp(10))));
        t.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                editWait(i);
            }
        });
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        lp.leftMargin = dp(6);
        row.addView(t, lp);
        return row;
    }

    private View gestureRow(final int i) {
        Macro.Gesture g = m.gestures.get(i);
        LinearLayout row = new LinearLayout(this);
        row.setGravity(Gravity.CENTER_VERTICAL);
        row.setPadding(dp(10), dp(8), dp(4), dp(8));
        row.setBackground(Ui.round(Ui.CARD, dp(14)));

        GestureThumb thumb = new GestureThumb(this, g, screenW, screenH);
        row.addView(thumb, new LinearLayout.LayoutParams(dp(40), dp(56)));

        String kind = Macro.kind(g, dp(12));
        LinearLayout col = titles((i + 1) + ". " + kind, Ui.formatMs(g.duration()) + " 동안 · " + where(g));
        col.setPadding(dp(12), 0, 0, 0);
        row.addView(col, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1));

        IconView del = new IconView(this, IconView.CLOSE);
        del.setIconColor(Ui.SUB).setIconScale(0.42f);
        del.setBackground(Ui.ripple(Ui.oval(0x00000000)));
        del.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                snapshot();
                m.removeGesture(i);
                rebuild();
            }
        });
        row.addView(del, new LinearLayout.LayoutParams(dp(40), dp(40)));
        LinearLayout.LayoutParams lp = matchWrap();
        lp.topMargin = dp(2);
        lp.bottomMargin = dp(2);
        row.setLayoutParams(lp);
        return row;
    }

    /** Rough screen position in words, e.g. "아래 왼쪽". */
    private String where(Macro.Gesture g) {
        if (g.strokes.isEmpty()) return "";
        Macro.Stroke s = g.strokes.get(0);
        float fx = s.xs[0] / Math.max(1, screenW), fy = s.ys[0] / Math.max(1, screenH);
        String v = fy < 0.33f ? "위" : fy < 0.66f ? "가운데" : "아래";
        String h = fx < 0.33f ? "왼쪽" : fx < 0.66f ? "가운데" : "오른쪽";
        if (v.equals("가운데") && h.equals("가운데")) return "화면 가운데";
        return v + " " + h;
    }

    // ============================================================ dialogs

    private void editWait(final int i) {
        final long cur = m.waitBefore(i);
        final long[] presets = {0, 100, 300, 500, 1000, 2000, 3000, 5000};
        String[] labels = new String[presets.length + 1];
        for (int k = 0; k < presets.length; k++) labels[k] = Ui.formatMs(presets[k]);
        labels[presets.length] = "직접 입력 (현재 " + Ui.formatMs(cur) + ")";
        dialog().setTitle((i) + "번과 " + (i + 1) + "번 사이 대기")
                .setItems(labels, new DialogInterface.OnClickListener() {
                    @Override
                    public void onClick(DialogInterface d, int which) {
                        if (which < presets.length) {
                            snapshot();
                            m.setWaitBefore(i, presets[which]);
                            rebuild();
                        } else {
                            askMs(cur, new Ms() {
                                @Override
                                public void set(long v) {
                                    snapshot();
                                    m.setWaitBefore(i, v);
                                    rebuild();
                                }
                            });
                        }
                    }
                })
                .setNegativeButton("취소", null)
                .show();
    }

    private interface Ms {
        void set(long v);
    }

    private void askMs(long cur, final Ms sink) {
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
                .setMessage("밀리초 · 1000이 1초")
                .setView(wrap)
                .setPositiveButton("확인", new DialogInterface.OnClickListener() {
                    @Override
                    public void onClick(DialogInterface d, int w) {
                        try {
                            sink.set(Math.max(0, Math.min(3600000, Long.parseLong(et.getText().toString().trim()))));
                        } catch (NumberFormatException ignored) {
                        }
                    }
                })
                .setNegativeButton("취소", null)
                .show();
        et.requestFocus();
    }

    private void compressDialog() {
        final long[][] options = {{1000, 300}, {2000, 500}, {3000, 1000}, {5000, 1000}};
        String[] labels = new String[options.length];
        for (int k = 0; k < options.length; k++) {
            int count = 0;
            for (int i = 1; i < m.gestures.size(); i++) if (m.waitBefore(i) > options[k][0]) count++;
            labels[k] = String.format(Locale.KOREA, "%s 넘는 대기 → %s  (%d곳)",
                    Ui.formatMs(options[k][0]), Ui.formatMs(options[k][1]), count);
        }
        dialog().setTitle("긴 대기 줄이기")
                .setItems(labels, new DialogInterface.OnClickListener() {
                    @Override
                    public void onClick(DialogInterface d, int which) {
                        snapshot();
                        int n = m.compressWaits(options[which][0], options[which][1]);
                        if (n == 0) undo.remove(undo.size() - 1);
                        Toast.makeText(EditorActivity.this, n == 0 ? "줄일 곳이 없습니다" : n + "곳을 줄였습니다",
                                Toast.LENGTH_SHORT).show();
                        rebuild();
                    }
                })
                .setNegativeButton("취소", null)
                .show();
    }

    private void appDialog() {
        String label = m.appLabel != null ? m.appLabel : m.pkg;
        dialog().setTitle("재생할 앱")
                .setMessage("'" + label + "' 이(가) 화면에 있을 때만 재생하고, 다른 화면으로 바뀌면 잠시 멈춥니다.\n\n"
                        + "해제하면 어느 앱에서든 재생합니다.")
                .setPositiveButton("해제", new DialogInterface.OnClickListener() {
                    @Override
                    public void onClick(DialogInterface d, int w) {
                        snapshot();
                        m.pkg = null;
                        m.appLabel = null;
                        rebuild();
                    }
                })
                .setNegativeButton("닫기", null)
                .show();
    }

    // ============================================================ thumbnail

    /** A tiny phone screen with the gesture drawn on it. */
    static class GestureThumb extends View {
        private final Macro.Gesture g;
        private final float sw, sh;
        private final Paint frame = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final Paint line = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final Paint dot = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final RectF r = new RectF();
        private final Path path = new Path();

        GestureThumb(Context c, Macro.Gesture g, float sw, float sh) {
            super(c);
            this.g = g;
            this.sw = sw;
            this.sh = sh;
            float d = c.getResources().getDisplayMetrics().density;
            frame.setStyle(Paint.Style.STROKE);
            frame.setStrokeWidth(1.2f * d);
            frame.setColor(0xFF3A3B40);
            line.setStyle(Paint.Style.STROKE);
            line.setStrokeWidth(2f * d);
            line.setStrokeCap(Paint.Cap.ROUND);
            line.setStrokeJoin(Paint.Join.ROUND);
            line.setColor(Ui.ACCENT);
            dot.setColor(Ui.ACCENT);
        }

        @Override
        protected void onDraw(Canvas c) {
            float w = getWidth(), h = getHeight();
            float d = getResources().getDisplayMetrics().density;
            // keep the phone's aspect ratio inside the view
            float bw = w - 2 * d, bh = h - 2 * d;
            float ratio = sw / sh;
            if (bw / bh > ratio) bw = bh * ratio;
            else bh = bw / ratio;
            float ox = (w - bw) / 2, oy = (h - bh) / 2;
            r.set(ox, oy, ox + bw, oy + bh);
            c.drawRoundRect(r, 4 * d, 4 * d, frame);
            // landscape recordings may go past the portrait frame: scale by the larger extent
            float maxX = sw, maxY = sh;
            for (Macro.Stroke s : g.strokes) {
                for (int i = 0; i < s.xs.length; i++) {
                    maxX = Math.max(maxX, s.xs[i]);
                    maxY = Math.max(maxY, s.ys[i]);
                }
            }
            float kx = bw / maxX, ky = bh / maxY;
            for (Macro.Stroke s : g.strokes) {
                if (s.xs.length == 0) continue;
                float x0 = ox + s.xs[0] * kx, y0 = oy + s.ys[0] * ky;
                if (s.xs.length > 1) {
                    path.reset();
                    path.moveTo(x0, y0);
                    for (int i = 1; i < s.xs.length; i++) path.lineTo(ox + s.xs[i] * kx, oy + s.ys[i] * ky);
                    c.drawPath(path, line);
                }
                c.drawCircle(x0, y0, 3.2f * d, dot);
            }
        }
    }
}
