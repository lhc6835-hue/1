package com.autotap.macro;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.database.Cursor;
import android.net.Uri;
import android.os.Bundle;

import moe.shizuku.api.BinderContainer;

/**
 * Receives the Shizuku server binder. The Shizuku app calls this provider
 * (authority = package + ".shizuku") with method "sendBinder" when it starts
 * and whenever our process starts.
 */
public class ShizukuProvider extends ContentProvider {

    static final String EXTRA_BINDER = "moe.shizuku.privileged.api.intent.extra.BINDER";

    @Override
    public boolean onCreate() {
        return true;
    }

    @Override
    public Bundle call(String method, String arg, Bundle extras) {
        if (extras == null) return null;
        extras.setClassLoader(BinderContainer.class.getClassLoader());
        Bundle reply = new Bundle();
        if ("sendBinder".equals(method)) {
            try {
                BinderContainer c = extras.getParcelable(EXTRA_BINDER);
                if (c != null && c.binder != null) Shz.onBinderReceived(getContext(), c.binder);
            } catch (RuntimeException ignored) {
            }
        } else if ("getBinder".equals(method)) {
            if (Shz.binder() != null) reply.putParcelable(EXTRA_BINDER, new BinderContainer(Shz.binder()));
        }
        return reply;
    }

    @Override
    public Cursor query(Uri uri, String[] p, String s, String[] a, String o) {
        return null;
    }

    @Override
    public String getType(Uri uri) {
        return null;
    }

    @Override
    public Uri insert(Uri uri, ContentValues v) {
        return null;
    }

    @Override
    public int delete(Uri uri, String s, String[] a) {
        return 0;
    }

    @Override
    public int update(Uri uri, ContentValues v, String s, String[] a) {
        return 0;
    }
}
