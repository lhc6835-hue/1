package com.autotap.macro;

import android.content.Context;
import android.content.pm.PackageManager;
import android.os.Bundle;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.RemoteException;

import java.util.ArrayList;
import java.util.List;

import moe.shizuku.server.IRemoteProcess;
import moe.shizuku.server.IShizukuApplication;
import moe.shizuku.server.IShizukuService;

/**
 * Minimal Shizuku client. Shizuku runs a helper with shell (adb) rights; through it
 * we can read the touchscreen directly, which lets recording happen without any
 * overlay sitting between the finger and the app.
 */
public final class Shz {
    private Shz() {}

    public static final String MANAGER = "moe.shizuku.privileged.api";

    public static final int NOT_INSTALLED = 0, NOT_RUNNING = 1, NO_PERMISSION = 2, READY = 3;

    public interface Listener {
        void onShizukuChanged();
    }

    private static final Handler MAIN = new Handler(Looper.getMainLooper());
    private static final List<Listener> LISTENERS = new ArrayList<>();
    private static IBinder binder;
    private static IShizukuService service;
    private static boolean granted;

    private static final IBinder.DeathRecipient DEATH = new IBinder.DeathRecipient() {
        @Override
        public void binderDied() {
            binder = null;
            service = null;
            granted = false;
            changed();
        }
    };

    private static final IShizukuApplication.Stub APP = new IShizukuApplication.Stub() {
        @Override
        public void bindApplication(Bundle b) {
            if (b != null) granted = b.getBoolean("shizuku:attach-reply-permission-granted", false);
            changed();
        }

        @Override
        public void dispatchRequestPermissionResult(int requestCode, Bundle b) {
            granted = b != null && b.getBoolean("shizuku:request-permission-reply-allowed", false);
            changed();
        }

        @Override
        public void showPermissionConfirmation(int uid, int pid, String pkg, int requestCode) {
        }
    };

    static IBinder binder() {
        return binder;
    }

    static synchronized void onBinderReceived(Context c, IBinder b) {
        if (b == null || b == binder) return;
        if (binder != null) {
            try {
                binder.unlinkToDeath(DEATH, 0);
            } catch (RuntimeException ignored) {
            }
        }
        binder = b;
        service = IShizukuService.Stub.asInterface(b);
        granted = false;
        try {
            b.linkToDeath(DEATH, 0);
        } catch (RemoteException e) {
            binder = null;
            service = null;
            changed();
            return;
        }
        try {
            Bundle args = new Bundle();
            args.putInt("shizuku:attach-api-version", 13);
            args.putString("shizuku:attach-package-name", c.getPackageName());
            service.attachApplication(APP, args);
        } catch (RemoteException | RuntimeException ignored) {
            // older servers: permission is still checked through checkSelfPermission()
        }
        changed();
    }

    private static void changed() {
        MAIN.post(new Runnable() {
            @Override
            public void run() {
                for (Listener l : new ArrayList<>(LISTENERS)) l.onShizukuChanged();
            }
        });
    }

    public static void addListener(Listener l) {
        if (!LISTENERS.contains(l)) LISTENERS.add(l);
    }

    public static void removeListener(Listener l) {
        LISTENERS.remove(l);
    }

    public static boolean installed(Context c) {
        try {
            c.getPackageManager().getPackageInfo(MANAGER, 0);
            return true;
        } catch (PackageManager.NameNotFoundException e) {
            return false;
        }
    }

    public static boolean running() {
        IBinder b = binder;
        return b != null && b.pingBinder();
    }

    public static boolean permitted() {
        if (!running()) return false;
        if (granted) return true;
        try {
            granted = service.checkSelfPermission();
        } catch (RemoteException | RuntimeException e) {
            granted = false;
        }
        return granted;
    }

    public static int status(Context c) {
        if (running()) return permitted() ? READY : NO_PERMISSION;
        return installed(c) ? NOT_RUNNING : NOT_INSTALLED;
    }

    public static boolean ready() {
        return running() && permitted();
    }

    /** Shows Shizuku's own permission dialog. */
    public static boolean requestPermission() {
        if (!running()) return false;
        try {
            service.requestPermission(1);
            return true;
        } catch (RemoteException | RuntimeException e) {
            return false;
        }
    }

    /** Starts a process with shell rights. */
    public static IRemoteProcess exec(String... cmd) throws RemoteException {
        IShizukuService s = service;
        if (s == null || !running()) throw new RemoteException("Shizuku not running");
        return s.newProcess(cmd, null, null);
    }
}
