# Builds 3 standalone, signed Android WebView APKs for GUARDX:
#   1. GuardX-Incharge.apk  (com.guardx.incharge)
#   2. GuardX-Guard.apk     (com.guardx.guard)
#   3. GuardX-Resident.apk  (com.guardx.resident)

$ErrorActionPreference = "Stop"

$sdk = "$env:LOCALAPPDATA\Android\Sdk"
$androidJar = "$sdk\platforms\android-35\android.jar"
$bt = "$sdk\build-tools\36.0.0"
$aapt2 = "$bt\aapt2.exe"
$d8 = "$bt\d8.bat"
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
    android:versionCode="1"
    android:versionName="1.0.0">
    <uses-sdk android:minSdkVersion="24" android:targetSdkVersion="34" />
    <uses-permission android:name="android.permission.INTERNET" />
    <uses-permission android:name="android.permission.ACCESS_NETWORK_STATE" />
    <uses-permission android:name="android.permission.CAMERA" />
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

import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.view.ViewGroup;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

public class MainActivity extends Activity {
    private static final String START_URL = "$($app.Url)";
    private static final int FILE_CHOOSER_REQ = 1001;
    private WebView webView;
    private ValueCallback<Uri[]> filePathCallback;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().setStatusBarColor(Color.parseColor("#24135F"));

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
        if (webView != null && webView.canGoBack()) {
            webView.goBack();
        } else {
            super.onBackPressed();
        }
    }
}
"@
  [System.IO.File]::WriteAllText((Join-Path $srcDir "MainActivity.java"), $java, (New-Object System.Text.UTF8Encoding $false))

  # 1. Compile resources with aapt2
  $resZip = Join-Path $dir "res.zip"
  & $aapt2 compile --dir $resDir -o $resZip

  # 2. Link base APK + generate R.java
  $unaligned = Join-Path $dir "unaligned.apk"
  & $aapt2 link -I $androidJar --manifest (Join-Path $dir "AndroidManifest.xml") -o $unaligned $resZip --java $genDir

  # 3. Compile Java (bytecode target 8 for maximum d8 & Android compatibility)
  $javaFiles = @((Join-Path $srcDir "MainActivity.java")) + (Get-ChildItem $genDir -Recurse -Filter "*.java" | Select-Object -ExpandProperty FullName)
  & javac --release 8 -classpath $androidJar -d $objDir $javaFiles
  if ($LASTEXITCODE -ne 0) { throw "javac failed" }

  # 4. Convert .class -> classes.dex via d8 (using 36.0.0 d8.jar directly)
  $classFiles = Get-ChildItem $objDir -Recurse -Filter "*.class" | Select-Object -ExpandProperty FullName
  & java -cp "$bt\lib\d8.jar" com.android.tools.r8.D8 --min-api 24 --lib $androidJar --output $dexDir $classFiles
  if ($LASTEXITCODE -ne 0) { throw "d8 failed" }

  # 5. Add classes.dex into unaligned APK
  Push-Location $dexDir
  & jar uf $unaligned classes.dex
  Pop-Location

  # 6. Zipalign
  $aligned = Join-Path $dir "aligned.apk"
  & $zipalign -f 4 $unaligned $aligned

  # 7. Sign APK
  $finalApk = Join-Path $rootDir $app.File
  & cmd /c "`"$apksigner`" sign --ks `"$keystore`" --ks-pass pass:guardx123 --key-pass pass:guardx123 --ks-key-alias guardx --out `"$finalApk`" `"$aligned`""

  # 8. Verify signature
  & cmd /c "`"$apksigner`" verify --print-certs `"$finalApk`""
}

Remove-Item $buildWork -Recurse -Force -ErrorAction SilentlyContinue
Write-Host "`nALL 3 APKs BUILT SUCCESSFULLY:"
Get-ChildItem $rootDir -Filter "*.apk" | Select-Object Name, Length
