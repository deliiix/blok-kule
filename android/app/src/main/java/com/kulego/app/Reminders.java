package com.kulego.app;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;

import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Tournament reminders. The page hands over a list of {at, t, b} (time in ms, title, text) through
 * KulegoNative.remind(); each one becomes an alarm that posts a notification, even if the app is closed.
 * The list is kept so the alarms can be set again after a reboot (see BootReceiver).
 */
public final class Reminders extends BroadcastReceiver {
    static final String PREFS = "reminders", CHANNEL = "tournament", ACTION = "com.kulego.app.REMIND";
    static final int MAX = 8;

    static void set(Context c, String json) {
        c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString("list", json == null ? "[]" : json).apply();
        schedule(c);
    }

    private static PendingIntent pending(Context c, int id, String title, String text, int flags) {
        Intent i = new Intent(c, Reminders.class).setAction(ACTION);
        if (title != null) i.putExtra("t", title).putExtra("b", text).putExtra("id", id);
        return PendingIntent.getBroadcast(c, id, i, flags | PendingIntent.FLAG_IMMUTABLE);
    }

    static void schedule(Context c) {
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        for (int id = 0; id < MAX; id++) {
            PendingIntent old = pending(c, id, null, null, PendingIntent.FLAG_NO_CREATE);
            if (old != null) { am.cancel(old); old.cancel(); }
        }
        SharedPreferences p = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        try {
            JSONArray a = new JSONArray(p.getString("list", "[]"));
            long now = System.currentTimeMillis();
            for (int id = 0; id < Math.min(a.length(), MAX); id++) {
                JSONObject o = a.getJSONObject(id);
                long at = o.getLong("at");
                if (at <= now) continue;
                String t = o.optString("t", "Kulego"), b = o.optString("b", "");
                if (t.length() > 80) t = t.substring(0, 80);
                if (b.length() > 200) b = b.substring(0, 200);
                am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at,
                        pending(c, id, t, b, PendingIntent.FLAG_UPDATE_CURRENT));
            }
        } catch (Exception ignored) { }
    }

    @Override
    public void onReceive(Context c, Intent i) {
        if (!ACTION.equals(i.getAction())) return;
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;
        Notification.Builder b;
        if (Build.VERSION.SDK_INT >= 26) {
            nm.createNotificationChannel(new NotificationChannel(CHANNEL, c.getString(R.string.channel_tournament),
                    NotificationManager.IMPORTANCE_HIGH));
            b = new Notification.Builder(c, CHANNEL);
        } else {
            b = new Notification.Builder(c).setPriority(Notification.PRIORITY_HIGH).setDefaults(Notification.DEFAULT_ALL);
        }
        Intent open = new Intent(c, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        b.setSmallIcon(R.drawable.ic_stat)
                .setContentTitle(i.getStringExtra("t"))
                .setContentText(i.getStringExtra("b"))
                .setAutoCancel(true)
                .setContentIntent(PendingIntent.getActivity(c, 0, open,
                        PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
        try { nm.notify(100 + i.getIntExtra("id", 0), b.build()); } catch (SecurityException ignored) { }
    }
}
