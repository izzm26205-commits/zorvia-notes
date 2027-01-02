package com.zorvia.notes;

import android.accounts.Account;
import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.webkit.JavascriptInterface;
import android.webkit.WebSettings;
import android.webkit.WebView;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.gms.auth.GoogleAuthUtil;
import com.google.android.gms.auth.UserRecoverableAuthException;
import com.google.android.gms.auth.api.signin.GoogleSignIn;
import com.google.android.gms.auth.api.signin.GoogleSignInAccount;
import com.google.android.gms.auth.api.signin.GoogleSignInClient;
import com.google.android.gms.auth.api.signin.GoogleSignInOptions;
import com.google.android.gms.auth.api.signin.GoogleSignInStatusCodes;
import com.google.android.gms.common.api.ApiException;
import com.google.android.gms.common.api.CommonStatusCodes;
import com.google.android.gms.common.api.Scope;
import com.google.android.gms.tasks.Task;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONObject;

public class MainActivity extends BridgeActivity {
  private static final String OAUTH_SCHEME = "com.zorvia.notes";
  private static final String OAUTH_HOST = "oauth";
  private static final String DEFAULT_SERVER_CLIENT_ID =
      "698835072272-1rel3293kecmr6i9qpfove3265d3nmq0.apps.googleusercontent.com";
  private static final String DRIVE_FILE_SCOPE = "https://www.googleapis.com/auth/drive.file";
  private static final String OAUTH2_TOKEN_SCOPE =
      "oauth2:https://www.googleapis.com/auth/userinfo.email "
          + "https://www.googleapis.com/auth/userinfo.profile "
          + "https://www.googleapis.com/auth/drive.file";

  private final Handler mainHandler = new Handler(Looper.getMainLooper());
  private String pendingOAuthFragment = null;

  @CapacitorPlugin(name = "NativeGoogleAuth")
  public static class NativeGoogleAuthPlugin extends Plugin {
    private final ExecutorService tokenExecutor = Executors.newSingleThreadExecutor();
    private GoogleSignInAccount pendingAccountForTokenRecovery = null;

    private static GoogleSignInClient buildGoogleSignInClient(
        Activity activity, String serverClientId) {
      String resolvedClientId =
          (serverClientId != null && !serverClientId.trim().isEmpty())
              ? serverClientId.trim()
              : DEFAULT_SERVER_CLIENT_ID;
      GoogleSignInOptions gso =
          new GoogleSignInOptions.Builder(GoogleSignInOptions.DEFAULT_SIGN_IN)
              .requestEmail()
              .requestProfile()
              .requestIdToken(resolvedClientId)
              .requestScopes(new Scope(DRIVE_FILE_SCOPE))
              .build();
      return GoogleSignIn.getClient(activity, gso);
    }

    @PluginMethod
    public void signIn(PluginCall call) {
      final Activity activity = getActivity();
      if (activity == null) {
        call.reject("Activity is not available", "NO_ACTIVITY");
        return;
      }
      final String serverClientId = call.getString("serverClientId", DEFAULT_SERVER_CLIENT_ID);
      final GoogleSignInClient client = buildGoogleSignInClient(activity, serverClientId);
      pendingAccountForTokenRecovery = null;

      activity.runOnUiThread(
          () -> {
            // Clear cached Play Services session so the native account chooser always appears
            client
                .signOut()
                .addOnCompleteListener(
                    activity,
                    task -> {
                      try {
                        Intent signInIntent = client.getSignInIntent();
                        startActivityForResult(call, signInIntent, "handleSignInResult");
                      } catch (Exception ex) {
                        call.reject(
                            "Failed to launch native Google Sign-In: " + ex.getMessage(),
                            "LAUNCH_FAILED",
                            ex);
                      }
                    });
          });
    }

    @PluginMethod
    public void signOut(PluginCall call) {
      final Activity activity = getActivity();
      if (activity == null) {
        call.resolve();
        return;
      }
      final GoogleSignInClient client = buildGoogleSignInClient(activity, DEFAULT_SERVER_CLIENT_ID);
      activity.runOnUiThread(
          () ->
              client
                  .signOut()
                  .addOnCompleteListener(activity, task -> call.resolve()));
    }

    @ActivityCallback
    private void handleSignInResult(PluginCall call, ActivityResult result) {
      if (call == null) return;
      if (result == null || result.getData() == null) {
        call.reject("Google Sign-In was cancelled", "CANCELLED");
        return;
      }

      Task<GoogleSignInAccount> task = GoogleSignIn.getSignedInAccountFromIntent(result.getData());
      try {
        GoogleSignInAccount account = task.getResult(ApiException.class);
        if (account == null || account.getEmail() == null || account.getEmail().isEmpty()) {
          call.reject("Google account information was empty", "EMPTY_ACCOUNT");
          return;
        }
        resolveAccountWithAccessToken(call, account, true);
      } catch (ApiException ex) {
        int statusCode = ex.getStatusCode();
        if (statusCode == GoogleSignInStatusCodes.SIGN_IN_CANCELLED
            || statusCode == CommonStatusCodes.CANCELED) {
          call.reject("Google Sign-In was cancelled", "CANCELLED", ex);
          return;
        }
        String statusName = GoogleSignInStatusCodes.getStatusCodeString(statusCode);
        call.reject(
            "Native Google Sign-In failed (" + statusCode + ": " + statusName + ")",
            "SIGN_IN_FAILED_" + statusCode,
            ex);
      } catch (Exception ex) {
        call.reject(
            "Native Google Sign-In error: " + ex.getMessage(), "SIGN_IN_FAILED", ex);
      }
    }

    @ActivityCallback
    private void handleAccessTokenRecovery(PluginCall call, ActivityResult result) {
      if (call == null) return;
      GoogleSignInAccount account = pendingAccountForTokenRecovery;
      pendingAccountForTokenRecovery = null;
      if (account == null) {
        call.reject("Google Sign-In session expired during consent", "FAILED");
        return;
      }
      if (result != null && result.getResultCode() == Activity.RESULT_OK) {
        resolveAccountWithAccessToken(call, account, false);
      } else {
        call.resolve(buildAccountPayload(account, null, "ACCESS_TOKEN_CONSENT_DENIED"));
      }
    }

    private void resolveAccountWithAccessToken(
        final PluginCall call, final GoogleSignInAccount account, final boolean allowRecovery) {
      final Activity activity = getActivity();
      if (activity == null) {
        call.resolve(buildAccountPayload(account, null, "NO_ACTIVITY"));
        return;
      }

      tokenExecutor.execute(
          () -> {
            String accessToken = null;
            String tokenError = null;
            try {
              Account androidAccount = account.getAccount();
              if (androidAccount == null) {
                androidAccount = new Account(account.getEmail(), "com.google");
              }
              accessToken =
                  GoogleAuthUtil.getToken(
                      activity.getApplicationContext(), androidAccount, OAUTH2_TOKEN_SCOPE);
            } catch (UserRecoverableAuthException recoverable) {
              if (allowRecovery && recoverable.getIntent() != null) {
                pendingAccountForTokenRecovery = account;
                final Intent recoveryIntent = recoverable.getIntent();
                activity.runOnUiThread(
                    () -> {
                      try {
                        startActivityForResult(
                            call, recoveryIntent, "handleAccessTokenRecovery");
                      } catch (Exception ex) {
                        pendingAccountForTokenRecovery = null;
                        call.resolve(buildAccountPayload(account, null, ex.getMessage()));
                      }
                    });
                return;
              }
              tokenError = recoverable.getMessage();
            } catch (Exception ex) {
              tokenError = ex.getMessage();
            }

            final String finalToken = accessToken;
            final String finalError = tokenError;
            activity.runOnUiThread(
                () -> call.resolve(buildAccountPayload(account, finalToken, finalError)));
          });
    }

    private JSObject buildAccountPayload(
        GoogleSignInAccount account, String accessToken, String tokenError) {
      JSObject payload = new JSObject();
      String email = account.getEmail() != null ? account.getEmail() : "";
      String displayName = account.getDisplayName();
      if (displayName == null || displayName.trim().isEmpty()) {
        displayName = account.getGivenName();
      }
      if (displayName == null || displayName.trim().isEmpty()) {
        int atIdx = email.indexOf('@');
        displayName = atIdx > 0 ? email.substring(0, atIdx) : "Google User";
      }
      String photoUrl = account.getPhotoUrl() != null ? account.getPhotoUrl().toString() : null;

      payload.put("email", email);
      payload.put("displayName", displayName);
      payload.put("name", displayName);
      payload.put("givenName", account.getGivenName());
      payload.put("familyName", account.getFamilyName());
      payload.put("photoUrl", photoUrl);
      payload.put("avatarUrl", photoUrl);
      payload.put("id", account.getId());
      payload.put("googleSub", account.getId());
      payload.put("idToken", account.getIdToken());
      payload.put("serverAuthCode", account.getServerAuthCode());
      payload.put("accessToken", accessToken);
      payload.put("expiresIn", 3600);
      payload.put("emailVerified", true);
      if (tokenError != null && !tokenError.trim().isEmpty()) {
        payload.put("tokenError", tokenError);
      }

      JSArray scopesArray = new JSArray();
      Set<Scope> grantedScopes = account.getGrantedScopes();
      if (grantedScopes != null && !grantedScopes.isEmpty()) {
        for (Scope scope : grantedScopes) {
          if (scope != null && scope.getScopeUri() != null) {
            scopesArray.put(scope.getScopeUri());
          }
        }
      }
      if (scopesArray.length() == 0) {
        scopesArray.put("openid");
        scopesArray.put("email");
        scopesArray.put("profile");
        scopesArray.put(DRIVE_FILE_SCOPE);
      }
      payload.put("scopes", scopesArray);
      return payload;
    }

    @Override
    protected void handleOnDestroy() {
      tokenExecutor.shutdownNow();
      super.handleOnDestroy();
    }
  }

  public class NativeAuthBridge {
    @JavascriptInterface
    public boolean isNativeAndroid() {
      return true;
    }

    @JavascriptInterface
    public void openExternalOAuth(final String url) {
      if (url == null || !url.startsWith("https://accounts.google.com/")) {
        return;
      }
      runOnUiThread(() -> {
        try {
          Intent browserIntent = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
          browserIntent.addCategory(Intent.CATEGORY_BROWSABLE);
          startActivity(browserIntent);
        } catch (Exception ignored) {
          // Ignore if no browser activity is available
        }
      });
    }
  }

  @Override
  public void onCreate(Bundle savedInstanceState) {
    registerPlugin(NativeGoogleAuthPlugin.class);
    super.onCreate(savedInstanceState);
    getWindow().getDecorView().setBackgroundColor(Color.parseColor("#090D16"));
    if (this.bridge != null && this.bridge.getWebView() != null) {
      WebView webView = this.bridge.getWebView();
      // Clear only WebView page/resource cache on startup so new Vercel deployments load immediately
      // without touching IndexedDB or localStorage (user notebooks and sessions remain safe).
      webView.clearCache(true);
      WebSettings settings = webView.getSettings();
      settings.setCacheMode(WebSettings.LOAD_DEFAULT);
      settings.setAllowFileAccess(true);
      settings.setAllowContentAccess(true);
      webView.setBackgroundColor(Color.parseColor("#090D16"));
      webView.addJavascriptInterface(new NativeAuthBridge(), "ZorviaNativeAuth");
      // Keep Capacitor's built-in BridgeWebChromeClient (registered in Bridge.java) so
      // onShowFileChooser (<input type="file"> for PDFs/images) and onPermissionRequest
      // (camera/mic with ActivityResultLauncher) both work natively on Android WebView.
    }
    handleOAuthIntent(getIntent());
  }

  @Override
  protected void onNewIntent(Intent intent) {
    super.onNewIntent(intent);
    setIntent(intent);
    handleOAuthIntent(intent);
  }

  private void handleOAuthIntent(Intent intent) {
    if (intent == null) return;
    Uri data = intent.getData();
    if (data == null) return;
    if (!OAUTH_SCHEME.equals(data.getScheme()) || !OAUTH_HOST.equals(data.getHost())) {
      return;
    }
    String fragment = data.getFragment();
    if (fragment == null || fragment.isEmpty()) {
      fragment = data.getEncodedQuery();
    }
    if (fragment == null || fragment.isEmpty()) {
      return;
    }
    pendingOAuthFragment = "#" + fragment;
    dispatchPendingOAuthFragment(0);
  }

  private void dispatchPendingOAuthFragment(final int attempt) {
    if (pendingOAuthFragment == null || attempt > 25) return;
    if (this.bridge == null || this.bridge.getWebView() == null) {
      mainHandler.postDelayed(() -> dispatchPendingOAuthFragment(attempt + 1), 300);
      return;
    }
    final WebView webView = this.bridge.getWebView();
    final String quotedHash = JSONObject.quote(pendingOAuthFragment);
    final String js =
        "(function(){if(typeof window.__zorviaHandleNativeOAuth==='function'){window.__zorviaHandleNativeOAuth("
            + quotedHash
            + ");return true;}return false;})();";
    webView.evaluateJavascript(
        js,
        result -> {
          if ("true".equals(result)) {
            pendingOAuthFragment = null;
          } else {
            mainHandler.postDelayed(() -> dispatchPendingOAuthFragment(attempt + 1), 300);
          }
        });
  }
}
