package com.kulego.app;

import android.app.Activity;
import android.webkit.WebView;

import androidx.annotation.NonNull;

import com.google.android.gms.ads.AdError;
import com.google.android.gms.ads.AdRequest;
import com.google.android.gms.ads.FullScreenContentCallback;
import com.google.android.gms.ads.LoadAdError;
import com.google.android.gms.ads.MobileAds;
import com.google.android.gms.ads.interstitial.InterstitialAd;
import com.google.android.gms.ads.interstitial.InterstitialAdLoadCallback;
import com.google.android.gms.ads.rewarded.RewardedAd;
import com.google.android.gms.ads.rewarded.RewardedAdLoadCallback;
import com.google.android.ump.ConsentInformation;
import com.google.android.ump.ConsentRequestParameters;
import com.google.android.ump.UserMessagingPlatform;

import java.util.concurrent.atomic.AtomicBoolean;

/**
 * AdMob: a full-screen ad between series and an optional rewarded ad (the player chooses to watch it to drop a penalty).
 * Consent (GDPR / KVKK) comes first through Google's User Messaging Platform; no ad is requested before it allows ads.
 * Ad unit ids come from the build (BuildConfig); without store ids the build uses Google's public test ids.
 * The page gets the outcome through window.kulegoAd(kind, result): result is done, reward, skip or fail.
 */
final class Ads {
    private final Activity act;
    private final WebView[] web;
    private final AtomicBoolean started = new AtomicBoolean(false);
    private ConsentInformation consent;
    private InterstitialAd inter;
    private RewardedAd reward;
    private boolean loadingInter, loadingReward, showing;

    Ads(Activity act, WebView[] web) {
        this.act = act;
        this.web = web;
    }

    void start() {
        consent = UserMessagingPlatform.getConsentInformation(act);
        ConsentRequestParameters p = new ConsentRequestParameters.Builder().build();
        consent.requestConsentInfoUpdate(act, p,
                () -> UserMessagingPlatform.loadAndShowConsentFormIfRequired(act, e -> init()),
                e -> init());
        // consent from an earlier session is enough to start right away
        if (consent.canRequestAds()) init();
    }

    private void init() {
        if (!consent.canRequestAds() || started.getAndSet(true)) return;
        new Thread(() -> MobileAds.initialize(act, s -> act.runOnUiThread(() -> {
            loadInter();
            loadReward();
        }))).start();
    }

    private void loadInter() {
        if (inter != null || loadingInter || !started.get()) return;
        loadingInter = true;
        InterstitialAd.load(act, BuildConfig.AD_INTER, new AdRequest.Builder().build(), new InterstitialAdLoadCallback() {
            @Override
            public void onAdLoaded(@NonNull InterstitialAd a) { inter = a; loadingInter = false; }

            @Override
            public void onAdFailedToLoad(@NonNull LoadAdError e) { loadingInter = false; }
        });
    }

    private void loadReward() {
        if (reward != null || loadingReward || !started.get()) return;
        loadingReward = true;
        RewardedAd.load(act, BuildConfig.AD_REWARD, new AdRequest.Builder().build(), new RewardedAdLoadCallback() {
            @Override
            public void onAdLoaded(@NonNull RewardedAd a) { reward = a; loadingReward = false; }

            @Override
            public void onAdFailedToLoad(@NonNull LoadAdError e) { loadingReward = false; }
        });
    }

    boolean ready(String kind) {
        return !showing && ("reward".equals(kind) ? reward != null : inter != null);
    }

    boolean privacyRequired() {
        return consent != null && consent.getPrivacyOptionsRequirementStatus()
                == ConsentInformation.PrivacyOptionsRequirementStatus.REQUIRED;
    }

    void privacy() {
        UserMessagingPlatform.showPrivacyOptionsForm(act, e -> init());
    }

    void show(String kind) {
        if (showing) { send(kind, "fail"); return; }
        if ("reward".equals(kind)) {
            RewardedAd a = reward;
            reward = null;
            if (a == null) { send(kind, "fail"); loadReward(); return; }
            final boolean[] earned = {false};
            showing = true;
            a.setFullScreenContentCallback(callback(kind, earned, this::loadReward));
            a.show(act, r -> earned[0] = true);
        } else {
            InterstitialAd a = inter;
            inter = null;
            if (a == null) { send(kind, "fail"); loadInter(); return; }
            showing = true;
            a.setFullScreenContentCallback(callback(kind, null, this::loadInter));
            a.show(act);
        }
    }

    private FullScreenContentCallback callback(String kind, boolean[] earned, Runnable reload) {
        return new FullScreenContentCallback() {
            @Override
            public void onAdDismissedFullScreenContent() {
                showing = false;
                send(kind, earned == null ? "done" : earned[0] ? "reward" : "skip");
                reload.run();
            }

            @Override
            public void onAdFailedToShowFullScreenContent(@NonNull AdError e) {
                showing = false;
                send(kind, "fail");
                reload.run();
            }
        };
    }

    private void send(String kind, String result) {
        WebView w = web[0];
        if (w == null) return;
        String js = "window.kulegoAd&&window.kulegoAd('" + ("reward".equals(kind) ? "reward" : "inter") + "','" + result + "')";
        act.runOnUiThread(() -> w.evaluateJavascript(js, null));
    }
}
