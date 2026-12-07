package com.autotap.macro;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RectF;
import android.view.View;

/** Small vector icons drawn with Canvas, so no image assets are needed. */
public class IconView extends View {
    public static final int GRIP = 0, REC = 1, STOP = 2, PLAY = 3, PLUS = 4, MINUS = 5,
            HOME = 6, CLOSE = 7, TARGET = 8, SWAP = 9,
            LIST = 10, GEAR = 11, MORE = 12, CHEVRON = 13, CHECK = 14;

    private int type;
    private int color = 0xFFFFFFFF;
    private float scale = 0.46f;
    private final Paint fill = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint line = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Path path = new Path();
    private final RectF rect = new RectF();

    public IconView(Context c, int type) {
        super(c);
        this.type = type;
        fill.setStyle(Paint.Style.FILL);
        line.setStyle(Paint.Style.STROKE);
        line.setStrokeCap(Paint.Cap.ROUND);
        line.setStrokeJoin(Paint.Join.ROUND);
    }

    public IconView setIcon(int t) {
        type = t;
        invalidate();
        return this;
    }

    public IconView setIconColor(int c) {
        color = c;
        invalidate();
        return this;
    }

    public IconView setIconScale(float s) {
        scale = s;
        invalidate();
        return this;
    }

    @Override
    protected void onDraw(Canvas c) {
        float w = getWidth(), h = getHeight();
        float k = Math.min(w, h) * scale;
        float ox = (w - k) / 2f, oy = (h - k) / 2f;
        float u = k / 24f;
        fill.setColor(color);
        line.setColor(color);
        line.setStrokeWidth(2.4f * u);
        path.reset();
        switch (type) {
            case GRIP:
                for (int col = 0; col < 2; col++)
                    for (int row = 0; row < 3; row++)
                        c.drawCircle(ox + (9 + 6 * col) * u, oy + (6 + 6 * row) * u, 1.9f * u, fill);
                break;
            case REC:
                c.drawCircle(ox + 12 * u, oy + 12 * u, 7.5f * u, fill);
                break;
            case STOP:
                rect.set(ox + 6 * u, oy + 6 * u, ox + 18 * u, oy + 18 * u);
                c.drawRoundRect(rect, 2.5f * u, 2.5f * u, fill);
                break;
            case PLAY:
                path.moveTo(ox + 7.5f * u, oy + 5 * u);
                path.lineTo(ox + 19.5f * u, oy + 12 * u);
                path.lineTo(ox + 7.5f * u, oy + 19 * u);
                path.close();
                line.setStrokeWidth(2f * u);
                c.drawPath(path, fill);
                c.drawPath(path, line);
                break;
            case PLUS:
                c.drawLine(ox + 12 * u, oy + 5 * u, ox + 12 * u, oy + 19 * u, line);
                c.drawLine(ox + 5 * u, oy + 12 * u, ox + 19 * u, oy + 12 * u, line);
                break;
            case MINUS:
                c.drawLine(ox + 5 * u, oy + 12 * u, ox + 19 * u, oy + 12 * u, line);
                break;
            case HOME:
                line.setStrokeWidth(2.1f * u);
                path.moveTo(ox + 4.5f * u, oy + 11 * u);
                path.lineTo(ox + 12 * u, oy + 4.5f * u);
                path.lineTo(ox + 19.5f * u, oy + 11 * u);
                path.moveTo(ox + 6.5f * u, oy + 9.5f * u);
                path.lineTo(ox + 6.5f * u, oy + 19.5f * u);
                path.lineTo(ox + 17.5f * u, oy + 19.5f * u);
                path.lineTo(ox + 17.5f * u, oy + 9.5f * u);
                c.drawPath(path, line);
                break;
            case CLOSE:
                c.drawLine(ox + 6.5f * u, oy + 6.5f * u, ox + 17.5f * u, oy + 17.5f * u, line);
                c.drawLine(ox + 17.5f * u, oy + 6.5f * u, ox + 6.5f * u, oy + 17.5f * u, line);
                break;
            case TARGET:
                line.setStrokeWidth(2f * u);
                c.drawCircle(ox + 12 * u, oy + 12 * u, 7 * u, line);
                c.drawLine(ox + 12 * u, oy + 1.5f * u, ox + 12 * u, oy + 6 * u, line);
                c.drawLine(ox + 12 * u, oy + 18 * u, ox + 12 * u, oy + 22.5f * u, line);
                c.drawLine(ox + 1.5f * u, oy + 12 * u, ox + 6 * u, oy + 12 * u, line);
                c.drawLine(ox + 18 * u, oy + 12 * u, ox + 22.5f * u, oy + 12 * u, line);
                c.drawCircle(ox + 12 * u, oy + 12 * u, 1.6f * u, fill);
                break;
            case LIST:
                line.setStrokeWidth(2.1f * u);
                for (int i = 0; i < 3; i++) {
                    float y = oy + (6.5f + 5.5f * i) * u;
                    c.drawCircle(ox + 5 * u, y, 1.4f * u, fill);
                    c.drawLine(ox + 9 * u, y, ox + 20 * u, y, line);
                }
                break;
            case GEAR: {
                line.setStrokeWidth(2f * u);
                float cx = ox + 12 * u, cy = oy + 12 * u;
                c.drawCircle(cx, cy, 6 * u, line);
                c.drawCircle(cx, cy, 2.2f * u, line);
                line.setStrokeWidth(3f * u);
                for (int i = 0; i < 8; i++) {
                    double a = Math.PI * i / 4;
                    c.drawLine(cx + (float) Math.cos(a) * 7.4f * u, cy + (float) Math.sin(a) * 7.4f * u,
                            cx + (float) Math.cos(a) * 9.4f * u, cy + (float) Math.sin(a) * 9.4f * u, line);
                }
                break;
            }
            case MORE:
                for (int i = 0; i < 3; i++) c.drawCircle(ox + 12 * u, oy + (6 + 6 * i) * u, 1.9f * u, fill);
                break;
            case CHEVRON:
                line.setStrokeWidth(2f * u);
                c.drawLine(ox + 9 * u, oy + 6 * u, ox + 15 * u, oy + 12 * u, line);
                c.drawLine(ox + 15 * u, oy + 12 * u, ox + 9 * u, oy + 18 * u, line);
                break;
            case CHECK:
                line.setStrokeWidth(2.4f * u);
                c.drawLine(ox + 5 * u, oy + 12.5f * u, ox + 10 * u, oy + 17.5f * u, line);
                c.drawLine(ox + 10 * u, oy + 17.5f * u, ox + 19.5f * u, oy + 7 * u, line);
                break;
            case SWAP:
                line.setStrokeWidth(2f * u);
                c.drawLine(ox + 5 * u, oy + 8 * u, ox + 18 * u, oy + 8 * u, line);
                c.drawLine(ox + 15 * u, oy + 5 * u, ox + 18 * u, oy + 8 * u, line);
                c.drawLine(ox + 15 * u, oy + 11 * u, ox + 18 * u, oy + 8 * u, line);
                c.drawLine(ox + 19 * u, oy + 16 * u, ox + 6 * u, oy + 16 * u, line);
                c.drawLine(ox + 9 * u, oy + 13 * u, ox + 6 * u, oy + 16 * u, line);
                c.drawLine(ox + 9 * u, oy + 19 * u, ox + 6 * u, oy + 16 * u, line);
                break;
        }
    }
}
