package com.kulego.app;

import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.JavascriptInterface;
import android.webkit.WebViewClient;
import android.window.OnBackInvokedDispatcher;

import androidx.webkit.WebViewAssetLoader;

/**
 * Kulego runs as a web page inside a WebView. The game files are packaged in assets/www and served from
 * https://appassets.androidplatform.net/assets/www/ so ES modules and WebAssembly load without file:// access.
 */
public class MainActivity extends Activity {
    private static final String HOST = "appassets.androidplatform.net";
    private static final String START = "https://" + HOST + "/assets/www/index.html";
    private static final int PICK = 7;
    private WebView web;
    private ValueCallback<Uri[]> fileCb;
    private WebViewAssetLoader loader;
    private final WebView[] webRef = new WebView[1];
    private Ads ads;

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        if (Build.VERSION.SDK_INT >= 28) {
            getWindow().getAttributes().layoutInDisplayCutoutMode =
                    WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
        }
        loader = new WebViewAssetLoader.Builder()
                .setDomain(HOST)
                .addPathHandler("/assets/", new WebViewAssetLoader.AssetsPathHandler(this))
                .build();
        createWebView();
        hideBars();
        ads = new Ads(this, webRef);
        ads.start();
        // Android 13+: system back gesture / button goes to the game first (see handleBack).
        if (Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                    OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::handleBack);
        }
        if (saved == null || web.restoreState(saved) == null) web.loadUrl(START);
    }

    private void createWebView() {
        web = new WebView(this);
        webRef[0] = web;
        web.setBackgroundColor(0xFF1B100A);
        setContentView(web);

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        // Nothing outside the packaged game needs local access.
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setGeolocationEnabled(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        s.setSupportMultipleWindows(false);
        s.setJavaScriptCanOpenWindowsAutomatically(false);

        // Only the packaged game is ever loaded in this WebView (other links open in the browser).
        web.addJavascriptInterface(new Bridge(), "KulegoNative");

        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
                return loader.shouldInterceptRequest(r.getUrl());
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                Uri u = r.getUrl();
                if (HOST.equals(u.getHost())) return false;
                // Any other link opens in the browser, never inside the game.
                if ("https".equals(u.getScheme())) {
                    try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (Exception ignored) { }
                }
                return true;
            }

            @Override
            public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) {
                // The page's renderer crashed or was killed for memory: rebuild the WebView instead of crashing the app.
                ViewGroup parent = (ViewGroup) v.getParent();
                if (parent != null) parent.removeView(v);
                v.destroy();
                createWebView();
                web.loadUrl(START);
                return true;
            }
        });

        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
                if (fileCb != null) fileCb.onReceiveValue(null);
                fileCb = cb;
                try {
                    startActivityForResult(p.createIntent(), PICK);
                } catch (Exception e) {
                    fileCb = null;
                    return false;
                }
                return true;
            }
        });
    }

    /** Called from the page: tournament reminders and the notification permission. */
    private final class Bridge {
        @JavascriptInterface
        public void remind(String json) { Reminders.set(getApplicationContext(), json); }

        @JavascriptInterface
        public boolean adReady(String kind) { return ads != null && ads.ready(kind); }

        @JavascriptInterface
        public void adShow(String kind) { runOnUiThread(() -> ads.show(kind)); }

        @JavascriptInterface
        public boolean adPrivacyNeeded() { return ads != null && ads.privacyRequired(); }

        @JavascriptInterface
        public void adPrivacy() { runOnUiThread(() -> ads.privacy()); }

        /** Google account picker; the ID token goes to window.kulegoGoogle ('' = cancelled, null = failed). */
        @JavascriptInterface
        public void googleSignIn(String webClientId) {
            runOnUiThread(() -> GoogleLogin.start(MainActivity.this, webClientId, webRef));
        }

        /** One-way hash of the device id, so that one phone has one ranking account. */
        @JavascriptInterface
        public String deviceId() { return GoogleLogin.deviceHash(getApplicationContext()); }

        @JavascriptInterface
        public void askNotify() {
            if (Build.VERSION.SDK_INT < 33) return;
            runOnUiThread(() -> {
                if (checkSelfPermission("android.permission.POST_NOTIFICATIONS") != PackageManager.PERMISSION_GRANTED)
                    requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"}, 8);
            });
        }
    }

    /** Asks the game what back means on the current screen; the page answers "exit" on the splash/menu. */
    private void handleBack() {
        web.evaluateJavascript("window.kulegoBack ? window.kulegoBack() : 'exit'", r -> {
            if (r != null && r.contains("exit")) finish();
        });
    }

    @SuppressWarnings("deprecation")
    @Override
    public void onBackPressed() {
        // Only reached below Android 13; newer versions use the callback registered in onCreate.
        handleBack();
    }

    @Override
    protected void onActivityResult(int req, int res, Intent data) {
        if (req == PICK && fileCb != null) {
            fileCb.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(res, data));
            fileCb = null;
            return;
        }
        super.onActivityResult(req, res, data);
    }

    @SuppressWarnings("deprecation")
    private void hideBars() {
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            WindowInsetsController c = getWindow().getInsetsController();
            if (c != null) {
                c.hide(WindowInsets.Type.statusBars() | WindowInsets.Type.navigationBars());
                c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            }
        } else {
            getWindow().getDecorView().setSystemUiVisibility(
                    View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                            | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                            | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
        }
    }

    @Override
    public void onWindowFocusChanged(boolean focus) {
        super.onWindowFocusChanged(focus);
        if (focus) hideBars();
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        web.saveState(out);
    }

    @Override
    protected void onPause() {
        // Tell the game first (it pauses a running turn), then freeze the page.
        web.evaluateJavascript("window.kulegoPause && window.kulegoPause()", null);
        web.onPause();
        super.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        web.onResume();
    }

    @Override
    protected void onDestroy() {
        webRef[0] = null;
        web.destroy();
        super.onDestroy();
    }
}
