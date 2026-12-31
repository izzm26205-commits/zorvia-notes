package com.zorvia.notes;

import android.Manifest;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.os.Bundle;
import android.webkit.PermissionRequest;
import android.webkit.WebChromeClient;
import androidx.annotation.NonNull;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import com.getcapacitor.BridgeActivity;
import java.util.ArrayList;
import java.util.List;

public class MainActivity extends BridgeActivity {
  private static final int PERMISSION_REQUEST_CODE = 101;
  private PermissionRequest pendingPermissionRequest;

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
            List<String> needed = new ArrayList<>();
            for (String res : request.getResources()) {
              if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(res)) {
                needed.add(Manifest.permission.CAMERA);
              } else if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(res)) {
                needed.add(Manifest.permission.RECORD_AUDIO);
              }
            }
            if (needed.isEmpty()) {
              needed.add(Manifest.permission.CAMERA);
            }

            List<String> missing = new ArrayList<>();
            for (String perm : needed) {
              if (ContextCompat.checkSelfPermission(MainActivity.this, perm) != PackageManager.PERMISSION_GRANTED) {
                missing.add(perm);
              }
            }

            if (missing.isEmpty()) {
              request.grant(request.getResources());
            } else {
              if (pendingPermissionRequest != null) {
                pendingPermissionRequest.deny();
              }
              pendingPermissionRequest = request;
              ActivityCompat.requestPermissions(
                MainActivity.this,
                missing.toArray(new String[0]),
                PERMISSION_REQUEST_CODE
              );
            }
          });
        }
      });
    }
  }

  @Override
  public void onRequestPermissionsResult(int requestCode, @NonNull String[] permissions, @NonNull int[] grantResults) {
    super.onRequestPermissionsResult(requestCode, permissions, grantResults);
    if (requestCode == PERMISSION_REQUEST_CODE && pendingPermissionRequest != null) {
      boolean allGranted = grantResults.length > 0;
      for (int res : grantResults) {
        if (res != PackageManager.PERMISSION_GRANTED) {
          allGranted = false;
          break;
        }
      }
      PermissionRequest req = pendingPermissionRequest;
      pendingPermissionRequest = null;
      if (allGranted) {
        req.grant(req.getResources());
      } else {
        req.deny();
      }
    }
  }
}
