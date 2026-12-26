package com.kulego.app;

import android.app.Activity;
import android.content.Context;
import android.os.CancellationSignal;
import android.provider.Settings;
import android.webkit.WebView;

import androidx.credentials.Credential;
import androidx.credentials.CredentialManager;
import androidx.credentials.CredentialManagerCallback;
import androidx.credentials.GetCredentialRequest;
import androidx.credentials.GetCredentialResponse;
import androidx.credentials.exceptions.GetCredentialCancellationException;
import androidx.credentials.exceptions.GetCredentialException;

import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption;
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential;

import org.json.JSONObject;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;

/** Optional sign-in: gets a Google ID token for the page, which signs in to Firebase with it. */
final class GoogleLogin {
    private GoogleLogin() { }

    static void start(Activity act, String webClientId, WebView[] web) {
        try {
            GetCredentialRequest req = new GetCredentialRequest.Builder()
                    .addCredentialOption(new GetSignInWithGoogleOption.Builder(webClientId).build())
                    .build();
            CredentialManager.create(act).getCredentialAsync(act, req, new CancellationSignal(), act::runOnUiThread,
                    new CredentialManagerCallback<GetCredentialResponse, GetCredentialException>() {
                        @Override
                        public void onResult(GetCredentialResponse r) {
                            Credential c = r.getCredential();
                            String token = null;
                            if (GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL.equals(c.getType())) {
                                try { token = GoogleIdTokenCredential.createFrom(c.getData()).getIdToken(); } catch (Exception ignored) { }
                            }
                            send(web, token);
                        }

                        @Override
                        public void onError(GetCredentialException e) {
                            send(web, e instanceof GetCredentialCancellationException ? "" : null);
                        }
                    });
        } catch (Exception e) {
            send(web, null);
        }
    }

    private static void send(WebView[] web, String token) {
        WebView w = web[0];
        if (w != null) w.evaluateJavascript("window.kulegoGoogle&&window.kulegoGoogle(" + (token == null ? "null" : JSONObject.quote(token)) + ")", null);
    }

    static String deviceHash(Context c) {
        try {
            String id = Settings.Secure.getString(c.getContentResolver(), Settings.Secure.ANDROID_ID);
            if (id == null || id.isEmpty()) return "";
            byte[] h = MessageDigest.getInstance("SHA-256").digest(("kulego:" + id).getBytes(StandardCharsets.UTF_8));
            StringBuilder b = new StringBuilder();
            for (byte x : h) b.append(String.format("%02x", x & 0xff));
            return b.toString();
        } catch (Exception e) {
            return "";
        }
    }
}
