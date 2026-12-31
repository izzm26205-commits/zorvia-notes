package com.zorvia.notes;

import android.graphics.Color;
import android.os.Bundle;
import android.webkit.WebSettings;
import android.webkit.WebView;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
  @Override
  public void onCreate(Bundle savedInstanceState) {
    super.onCreate(savedInstanceState);
    getWindow().getDecorView().setBackgroundColor(Color.parseColor("#090D16"));
    if (this.bridge != null && this.bridge.getWebView() != null) {
      WebView webView = this.bridge.getWebView();
      // Clear only WebView page/resource cache on startup so new Vercel deployments load immediately
      // without touching IndexedDB or localStorage (user notebooks remain safe).
      webView.clearCache(true);
      WebSettings settings = webView.getSettings();
      settings.setCacheMode(WebSettings.LOAD_DEFAULT);
      settings.setAllowFileAccess(true);
      settings.setAllowContentAccess(true);
      webView.setBackgroundColor(Color.parseColor("#090D16"));
      // Keep Capacitor's built-in BridgeWebChromeClient (registered in Bridge.java) so
      // onShowFileChooser (<input type="file"> for PDFs/images) and onPermissionRequest
      // (camera/mic with ActivityResultLauncher) both work natively on Android WebView.
    }
  }
}
