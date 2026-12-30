package com.zorvia.notes;

import android.Manifest;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.os.Bundle;
import android.webkit.PermissionRequest;
import android.webkit.WebChromeClient;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
  @Override
  public void onCreate(Bundle savedInstanceState) {
    super.onCreate(savedInstanceState);
    getWindow().getDecorView().setBackgroundColor(Color.parseColor("#090D16"));
    if (this.bridge != null && this.bridge.getWebView() != null) {
      this.bridge.getWebView().setBackgroundColor(Color.parseColor("#090D16"));
      this.bridge.getWebView().setWebChromeClient(new WebChromeClient() {
        @Override
        public void onPermissionRequest(final PermissionRequest request) {
          runOnUiThread(() -> {
            String[] needed = new String[]{Manifest.permission.CAMERA, Manifest.permission.RECORD_AUDIO};
            boolean missing = false;
            for (String perm : needed) {
              if (ContextCompat.checkSelfPermission(MainActivity.this, perm) != PackageManager.PERMISSION_GRANTED) {
                missing = true;
              }
            }
            if (missing) {
              ActivityCompat.requestPermissions(MainActivity.this, needed, 101);
            }
            request.grant(request.getResources());
          });
        }
      });
    }
  }
}
