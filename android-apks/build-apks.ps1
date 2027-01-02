# Builds 3 standalone, signed Android WebView APKs for GUARDX (v1.1.0):
#   1. GuardX-Incharge.apk  (com.guardx.incharge)
#   2. GuardX-Guard.apk     (com.guardx.guard)
#   3. GuardX-Resident.apk  (com.guardx.resident)
# Features: Runtime Camera permission + WebRTC camera/QR grant + JS Back button bridge

$ErrorActionPreference = "Stop"

$sdk = "$env:LOCALAPPDATA\Android\Sdk"
$androidJar = "$sdk\platforms\android-35\android.jar"
$bt = "$sdk\build-tools\36.0.0"
$aapt2 = "$bt\aapt2.exe"
$zipalign = "$bt\zipalign.exe"
$apksigner = "$bt\apksigner.bat"

$rootDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$iconSrc = Join-Path (Split-Path -Parent $rootDir) "shared\icon-192.png"
$keystore = Join-Path $rootDir "guardx-release.jks"
$buildWork = Join-Path $rootDir "_build"

if (-not (Test-Path $keystore)) {
  Write-Host "Generating signing keystore..."
  & keytool -genkeypair -v -keystore $keystore -storepass guardx123 -keypass guardx123 `
    -alias guardx -keyalg RSA -keysize 2048 -validity 10000 `
    -dname "CN=GUARDX, OU=Security, O=GUARDX, L=India, S=IN, C=IN" | Out-Null
}

$apps = @(
  @{ Name = "GuardX Incharge"; File = "GuardX-Incharge.apk"; Pkg = "com.guardx.incharge"; Url = "https://sandipsah677-png.github.io/Guardx/incharge/" },
  @{ Name = "GuardX Guard";    File = "GuardX-Guard.apk";    Pkg = "com.guardx.guard";    Url = "https://sandipsah677-png.github.io/Guardx/guard/" },
  @{ Name = "GuardX Resident"; File = "GuardX-Resident.apk"; Pkg = "com.guardx.resident"; Url = "https://sandipsah677-png.github.io/Guardx/resident/" }
)

foreach ($app in $apps) {
  Write-Host "`n=== Building $($app.File) ($($app.Pkg)) ==="
  $dir = Join-Path $buildWork $app.Pkg
  if (Test-Path $dir) { Remove-Item $dir -Recurse -Force }
  $pkgPath = $app.Pkg.Replace(".", "\")
  $srcDir = Join-Path $dir "src\$pkgPath"
  $resDir = Join-Path $dir "res"
  $mipDir = Join-Path $resDir "mipmap-xxxhdpi"
  $valDir = Join-Path $resDir "values"
  $objDir = Join-Path $dir "obj"
  $dexDir = Join-Path $dir "dex"
  $genDir = Join-Path $dir "gen"
  New-Item -ItemType Directory -Force -Path $srcDir, $mipDir, $valDir, $objDir, $dexDir, $genDir | Out-Null

  Copy-Item $iconSrc (Join-Path $mipDir "ic_launcher.png") -Force

  $manifest = @"
<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android"
    package="$($app.Pkg)"
    android:versionCode="2"
    android:versionName="1.1.0">
    <uses-sdk android:minSdkVersion="24" android:targetSdkVersion="34" />
    <uses-permission android:name="android.permission.INTERNET" />
    <uses-permission android:name="android.permission.ACCESS_NETWORK_STATE" />
    <uses-permission android:name="android.permission.CAMERA" />
    <uses-feature android:name="android.hardware.camera" android:required="false" />
    <uses-feature android:name="android.hardware.camera.autofocus" android:required="false" />
    <application
        android:label="$($app.Name)"
        android:icon="@mipmap/ic_launcher"
        android:usesCleartextTraffic="true"
        android:hardwareAccelerated="true"
        android:theme="@style/AppTheme">
        <activity
            android:name=".MainActivity"
            android:exported="true"
            android:configChanges="orientation|screenSize|keyboardHidden">
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>
        </activity>
    </application>
</manifest>
"@
  [System.IO.File]::WriteAllText((Join-Path $dir "AndroidManifest.xml"), $manifest, (New-Object System.Text.UTF8Encoding $false))

  $styles = @"
<?xml version="1.0" encoding="utf-8"?>
<resources>
    <style name="AppTheme" parent="@android:style/Theme.Material.Light.NoActionBar">
        <item name="android:statusBarColor">#24135F</item>
        <item name="android:navigationBarColor">#FFFFFF</item>
        <item name="android:windowBackground">#F5F3FC</item>
    </style>
</resources>
"@
  [System.IO.File]::WriteAllText((Join-Path $valDir "styles.xml"), $styles, (New-Object System.Text.UTF8Encoding $false))

  $java = @"
package $($app.Pkg);

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.view.ViewGroup;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

public class MainActivity extends Activity {
    private static final String START_URL = "$($app.Url)";
    private static final int FILE_CHOOSER_REQ = 1001;
    private static final int CAMERA_PERM_REQ = 1002;
    private WebView webView;
    private ValueCallback<Uri[]> filePathCallback;
    private PermissionRequest pendingWebPermission;

    public class AndroidBridge {
        @JavascriptInterface
        public void exitApp() {
            runOnUiThread(() -> finish());
        }
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().setStatusBarColor(Color.parseColor("#24135F"));

        if (checkSelfPermission(Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(new String[]{Manifest.permission.CAMERA}, CAMERA_PERM_REQ);
        }

        webView = new WebView(this);
        webView.setLayoutParams(new ViewGroup.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT,
            ViewGroup.LayoutParams.MATCH_PARENT
        ));

        WebSettings s = webView.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setAllowFileAccess(true);
        s.setAllowContentAccess(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);

        webView.addJavascriptInterface(new AndroidBridge(), "GuardXAndroid");

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (uri != null && "sandipsah677-png.github.io".equalsIgnoreCase(uri.getHost())) {
                    return false;
                }
                if (uri != null) {
                    try {
                        startActivity(new Intent(Intent.ACTION_VIEW, uri));
                        return true;
                    } catch (Exception ignored) {}
                }
                return false;
            }
        });

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onPermissionRequest(final PermissionRequest request) {
                runOnUiThread(() -> {
                    if (checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) {
                        request.grant(request.getResources());
                    } else {
                        pendingWebPermission = request;
                        requestPermissions(new String[]{Manifest.permission.CAMERA}, CAMERA_PERM_REQ);
                    }
                });
            }

            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (filePathCallback != null) filePathCallback.onReceiveValue(null);
                filePathCallback = callback;
                try {
                    startActivityForResult(params.createIntent(), FILE_CHOOSER_REQ);
                    return true;
                } catch (Exception e) {
                    filePathCallback = null;
                    return false;
                }
            }
        });

        setContentView(webView);
        if (savedInstanceState != null) {
            webView.restoreState(savedInstanceState);
        } else {
            webView.loadUrl(START_URL);
        }
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        if (requestCode == CAMERA_PERM_REQ && pendingWebPermission != null) {
            if (grantResults.length > 0 && grantResults[0] == PackageManager.PERMISSION_GRANTED) {
                pendingWebPermission.grant(pendingWebPermission.getResources());
            } else {
                pendingWebPermission.deny();
            }
            pendingWebPermission = null;
            return;
        }
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        if (requestCode == FILE_CHOOSER_REQ && filePathCallback != null) {
            Uri[] results = WebChromeClient.FileChooserParams.parseResult(resultCode, data);
            filePathCallback.onReceiveValue(results);
            filePathCallback = null;
            return;
        }
        super.onActivityResult(requestCode, resultCode, data);
    }

    @Override
    protected void onSaveInstanceState(Bundle outState) {
        super.onSaveInstanceState(outState);
        if (webView != null) webView.saveState(outState);
    }

    @Override
    public void onBackPressed() {
        if (webView != null) {
            webView.evaluateJavascript(
                "(typeof window.handleAndroidBack === 'function') ? window.handleAndroidBack() : 'fallback'",
                value -> {
                    if (value == null || !value.contains("handled")) {
                        if (webView.canGoBack()) {
                            webView.goBack();
                        } else {
                            finish();
                        }
                    }
                }
            );
        } else {
            super.onBackPressed();
        }
    }
}
"@
  [System.IO.File]::WriteAllText((Join-Path $srcDir "MainActivity.java"), $java, (New-Object System.Text.UTF8Encoding $false))

  $resZip = Join-Path $dir "res.zip"
  & $aapt2 compile --dir $resDir -o $resZip
  if ($LASTEXITCODE -ne 0) { throw "aapt2 compile failed" }

  $unaligned = Join-Path $dir "unaligned.apk"
  & $aapt2 link -I $androidJar --manifest (Join-Path $dir "AndroidManifest.xml") -o $unaligned $resZip --java $genDir
  if ($LASTEXITCODE -ne 0) { throw "aapt2 link failed" }

  $javaFiles = @((Join-Path $srcDir "MainActivity.java")) + (Get-ChildItem $genDir -Recurse -Filter "*.java" | Select-Object -ExpandProperty FullName)
  & javac --release 8 -classpath $androidJar -d $objDir $javaFiles
  if ($LASTEXITCODE -ne 0) { throw "javac failed" }

  $classFiles = Get-ChildItem $objDir -Recurse -Filter "*.class" | Select-Object -ExpandProperty FullName
  & java -cp "$bt\lib\d8.jar" com.android.tools.r8.D8 --min-api 24 --lib $androidJar --output $dexDir $classFiles
  if ($LASTEXITCODE -ne 0) { throw "d8 failed" }

  Push-Location $dexDir
  & jar uf $unaligned classes.dex
  Pop-Location

  $aligned = Join-Path $dir "aligned.apk"
  & $zipalign -f 4 $unaligned $aligned
  if ($LASTEXITCODE -ne 0) { throw "zipalign failed" }

  $finalApk = Join-Path $rootDir $app.File
  & cmd /c "`"$apksigner`" sign --ks `"$keystore`" --ks-pass pass:guardx123 --key-pass pass:guardx123 --ks-key-alias guardx --out `"$finalApk`" `"$aligned`""
  if ($LASTEXITCODE -ne 0) { throw "apksigner failed" }

  & cmd /c "`"$apksigner`" verify --print-certs `"$finalApk`""
}

Remove-Item $buildWork -Recurse -Force -ErrorAction SilentlyContinue
Write-Host "`nALL 3 APKs (v1.1.0) BUILT SUCCESSFULLY:"
Get-ChildItem $rootDir -Filter "*.apk" | Select-Object Name, Length
