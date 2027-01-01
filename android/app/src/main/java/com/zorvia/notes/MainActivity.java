package com.zorvia.notes;

import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.webkit.JavascriptInterface;
import android.webkit.WebSettings;
import android.webkit.WebView;
import com.getcapacitor.BridgeActivity;
import org.json.JSONObject;

public class MainActivity extends BridgeActivity {
  private static final String OAUTH_SCHEME = "com.zorvia.notes";
  private static final String OAUTH_HOST = "oauth";
  private final Handler mainHandler = new Handler(Looper.getMainLooper());
  private String pendingOAuthFragment = null;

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
