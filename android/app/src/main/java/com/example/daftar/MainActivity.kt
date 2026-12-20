package com.example.daftar

import android.annotation.SuppressLint
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.view.ViewGroup
import android.webkit.JavascriptInterface
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.widget.FrameLayout
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.biometric.BiometricManager
import androidx.biometric.BiometricPrompt
import androidx.core.content.ContextCompat
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.updatePadding
import androidx.fragment.app.FragmentActivity
import androidx.webkit.WebViewAssetLoader
import androidx.webkit.WebViewClientCompat
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import java.util.concurrent.TimeUnit

class MainActivity : FragmentActivity() {

    private lateinit var root: FrameLayout
    private lateinit var webView: WebView
    private var filePathCallback: ValueCallback<Array<Uri>>? = null

    private val fileChooser = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
        val cb = filePathCallback ?: return@registerForActivityResult
        filePathCallback = null
        val data = result.data
        val uris: Array<Uri>? = when {
            result.resultCode != RESULT_OK || data == null -> null
            data.clipData != null -> {
                val clip = data.clipData!!
                Array(clip.itemCount) { clip.getItemAt(it).uri }
            }
            data.data != null -> arrayOf(data.data!!)
            else -> null
        }
        cb.onReceiveValue(uris)
    }

    private val storagePermission = registerForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        if (granted) BackupHelper.ensureFolder(this)
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        WindowCompat.setDecorFitsSystemWindows(window, false)

        root = FrameLayout(this)
        root.setBackgroundColor(Color.parseColor("#F7F7F9"))
        webView = WebView(this)
        root.addView(
            webView,
            FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT)
        )
        setContentView(root)

        /* احترام شريط الحالة (الشبكة/البطارية/الواي فاي) وشريط التنقل ولوحة المفاتيح:
           المحتوى لا يُرسم خلفها أبداً */
        ViewCompat.setOnApplyWindowInsetsListener(root) { v, insets ->
            val bars = insets.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.ime())
            v.updatePadding(left = bars.left, top = bars.top, right = bars.right, bottom = bars.bottom)
            insets
        }
        applySystemBars(false)

        val ws = webView.settings
        ws.javaScriptEnabled = true
        ws.domStorageEnabled = true
        ws.databaseEnabled = true
        ws.allowFileAccess = false
        ws.allowContentAccess = false
        ws.mediaPlaybackRequiresUserGesture = false
        ws.textZoom = 100
        ws.mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
        ws.userAgentString = ws.userAgentString + " DaftarApp/2.0.0"

        webView.addJavascriptInterface(Bridge(), "AndroidDaftar")

        val assetLoader = WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this))
            .build()

        webView.webViewClient = object : WebViewClientCompat() {
            override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? =
                assetLoader.shouldInterceptRequest(request.url)

            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                val url = request.url
                if (url.host == "appassets.androidplatform.net") return false
                return try {
                    startActivity(Intent(Intent.ACTION_VIEW, url))
                    true
                } catch (e: Exception) {
                    true
                }
            }
        }

        webView.webChromeClient = object : WebChromeClient() {
            override fun onShowFileChooser(
                view: WebView?,
                callback: ValueCallback<Array<Uri>>?,
                params: FileChooserParams?
            ): Boolean {
                filePathCallback?.onReceiveValue(null)
                filePathCallback = callback
                return try {
                    val intent = params?.createIntent() ?: Intent(Intent.ACTION_GET_CONTENT).apply {
                        addCategory(Intent.CATEGORY_OPENABLE)
                        type = "*/*"
                    }
                    fileChooser.launch(intent)
                    true
                } catch (e: Exception) {
                    filePathCallback = null
                    false
                }
            }
        }

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (webView.canGoBack()) webView.goBack() else finish()
            }
        })

        webView.loadUrl("https://appassets.androidplatform.net/assets/www/index.html")

        /* أول تشغيل بعد التثبيت: إنشاء مجلد Daftar في الذاكرة الرئيسية */
        if (BackupHelper.isFirstRun(this)) {
            BackupHelper.ensureFolder(this)
            BackupHelper.markRun(this)
        }
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q &&
            ContextCompat.checkSelfPermission(this, android.Manifest.permission.WRITE_EXTERNAL_STORAGE) != PackageManager.PERMISSION_GRANTED
        ) {
            storagePermission.launch(android.Manifest.permission.WRITE_EXTERNAL_STORAGE)
        }
        scheduleDailyBackup()
    }

    private fun scheduleDailyBackup() {
        val req = PeriodicWorkRequestBuilder<BackupWorker>(1, TimeUnit.DAYS)
            .setInitialDelay(12, TimeUnit.HOURS)
            .build()
        try {
            WorkManager.getInstance(this)
                .enqueueUniquePeriodicWork("daftar-daily-backup", ExistingPeriodicWorkPolicy.KEEP, req)
        } catch (e: Exception) {
        }
    }

    private fun applySystemBars(dark: Boolean) {
        val color = if (dark) Color.parseColor("#141517") else Color.parseColor("#F7F7F9")
        root.setBackgroundColor(color)
        window.statusBarColor = color
        window.navigationBarColor = color
        val ctrl = WindowCompat.getInsetsController(window, window.decorView)
        ctrl.isAppearanceLightStatusBars = !dark
        ctrl.isAppearanceLightNavigationBars = !dark
    }

    private fun hasBiometric(): Boolean {
        val bm = BiometricManager.from(this)
        val auth = BiometricManager.Authenticators.BIOMETRIC_STRONG or BiometricManager.Authenticators.BIOMETRIC_WEAK
        return bm.canAuthenticate(auth) == BiometricManager.BIOMETRIC_SUCCESS
    }

    private fun authenticateBiometric(callbackId: String) {
        if (!hasBiometric()) {
            sendBioResult(callbackId, false)
            return
        }
        runOnUiThread {
            try {
                val prompt = BiometricPrompt(
                    this,
                    ContextCompat.getMainExecutor(this),
                    object : BiometricPrompt.AuthenticationCallback() {
                        override fun onAuthenticationSucceeded(result: BiometricPrompt.AuthenticationResult) {
                            sendBioResult(callbackId, true)
                        }

                        override fun onAuthenticationError(errorCode: Int, errString: CharSequence) {
                            sendBioResult(callbackId, false)
                        }
                    }
                )
                val info = BiometricPrompt.PromptInfo.Builder()
                    .setTitle("قفل البصمة")
                    .setSubtitle("المس البصمة لفتح دفتر حساباتي")
                    .setNegativeButtonText("إلغاء")
                    .setAllowedAuthenticators(
                        BiometricManager.Authenticators.BIOMETRIC_STRONG or BiometricManager.Authenticators.BIOMETRIC_WEAK
                    )
                    .setConfirmationRequired(false)
                    .build()
                prompt.authenticate(info)
            } catch (e: Exception) {
                sendBioResult(callbackId, false)
            }
        }
    }

    private fun sendBioResult(id: String, ok: Boolean) {
        runOnUiThread {
            val js = "window.__daftarBioResult && window.__daftarBioResult(${jsStr(id)}, $ok)"
            try {
                webView.evaluateJavascript(js, null)
            } catch (e: Exception) {
            }
        }
    }

    private fun jsStr(s: String): String {
        val sb = StringBuilder("\"")
        for (c in s) {
            when (c) {
                '\\' -> sb.append("\\\\")
                '"' -> sb.append("\\\"")
                '\n' -> sb.append("\\n")
                '\r' -> sb.append("\\r")
                else -> sb.append(c)
            }
        }
        return sb.append("\"").toString()
    }

    inner class Bridge {
        @JavascriptInterface
        fun isAndroidApp(): Boolean = true

        @JavascriptInterface
        fun hasBiometric(): Boolean = hasBiometric()

        @JavascriptInterface
        fun authenticateBiometric(id: String) = this@MainActivity.authenticateBiometric(id)

        @JavascriptInterface
        fun syncData(json: String) {
            BackupHelper.saveMirror(this@MainActivity, json)
        }

        @JavascriptInterface
        fun saveBackupNow(json: String): Boolean {
            BackupHelper.saveMirror(this@MainActivity, json)
            return BackupHelper.saveDailyBackup(this@MainActivity, json)
        }

        @JavascriptInterface
        fun saveFile(name: String, mime: String, base64: String): Boolean =
            BackupHelper.saveDownload(this@MainActivity, name, mime, base64)

        @JavascriptInterface
        fun copyText(text: String) {
            runOnUiThread {
                try {
                    val cm = getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
                    cm.setPrimaryClip(ClipData.newPlainText("دفتر حساباتي", text))
                } catch (e: Exception) {
                }
            }
        }

        @JavascriptInterface
        fun setTheme(dark: Boolean) {
            runOnUiThread { applySystemBars(dark) }
        }

        @JavascriptInterface
        fun backupFolder(): String = BackupHelper.folderLabel()
    }
}
