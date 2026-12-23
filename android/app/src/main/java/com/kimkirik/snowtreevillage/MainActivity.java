package com.kimkirik.snowtreevillage;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.pm.ActivityInfo;
import android.graphics.Color;
import android.os.Bundle;
import android.view.View;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.TextView;
import java.io.IOException;
import java.io.InputStream;

public class MainActivity extends Activity {
    private static final String OFFLINE_HOST = "snow-tree-village.local";
    private static final String GAME_URL = "https://" + OFFLINE_HOST + "/index.html?apk=1";
    private WebView webView;
    private TextView errorView;

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_PORTRAIT);
        getWindow().setStatusBarColor(Color.rgb(11, 19, 48));
        getWindow().setNavigationBarColor(Color.rgb(8, 13, 34));

        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.rgb(8, 13, 34));

        webView = new WebView(this);
        webView.setBackgroundColor(Color.rgb(8, 13, 34));
        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setUseWideViewPort(true);
        settings.setLoadWithOverviewMode(false);
        settings.setSupportZoom(false);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);
        settings.setTextZoom(100);
        webView.setOverScrollMode(View.OVER_SCROLL_NEVER);

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                if (request == null || request.getUrl() == null) return null;
                if (!OFFLINE_HOST.equalsIgnoreCase(request.getUrl().getHost())) return null;
                String rawPath = request.getUrl().getPath();
                if (rawPath == null || rawPath.isEmpty() || "/".equals(rawPath)) {
                    rawPath = "/index.html";
                }
                if (rawPath.contains("..")) return null;
                String assetPath = "web" + (rawPath.startsWith("/") ? rawPath : "/" + rawPath);
                try {
                    InputStream stream = getAssets().open(assetPath);
                    return new WebResourceResponse(guessMimeType(assetPath), "UTF-8", stream);
                } catch (IOException e) {
                    return null;
                }
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                if (request.isForMainFrame()) {
                    webView.setVisibility(View.GONE);
                    errorView.setVisibility(View.VISIBLE);
                }
            }
        });

        errorView = new TextView(this);
        errorView.setText("설원의 세계수를 불러오지 못했어요.\n화면을 터치해 다시 시도해 주세요.");
        errorView.setTextColor(Color.rgb(255, 240, 200));
        errorView.setTextSize(17);
        errorView.setGravity(17);
        errorView.setPadding(48, 24, 48, 24);
        errorView.setVisibility(View.GONE);
        errorView.setOnClickListener(v -> loadGame());

        root.addView(webView, new FrameLayout.LayoutParams(-1, -1));
        root.addView(errorView, new FrameLayout.LayoutParams(-1, -1));
        setContentView(root);
        loadGame();
    }

    private void loadGame() {
        errorView.setVisibility(View.GONE);
        webView.setVisibility(View.VISIBLE);
        webView.loadUrl(GAME_URL);
    }

    private String guessMimeType(String path) {
        String lower = path.toLowerCase();
        if (lower.endsWith(".html")) return "text/html";
        if (lower.endsWith(".js") || lower.endsWith(".mjs")) return "application/javascript";
        if (lower.endsWith(".css")) return "text/css";
        if (lower.endsWith(".png")) return "image/png";
        if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
        if (lower.endsWith(".svg")) return "image/svg+xml";
        if (lower.endsWith(".json") || lower.endsWith(".webmanifest")) return "application/json";
        return "application/octet-stream";
    }
}
