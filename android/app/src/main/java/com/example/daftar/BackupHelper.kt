package com.example.daftar

import android.content.ContentValues
import android.content.Context
import android.media.MediaScannerConnection
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import android.util.Base64
import java.io.File
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.concurrent.Executors

/**
 * النسخ الاحتياطي اليومي إلى مجلد Daftar في الذاكرة الرئيسية
 * (Documents/Daftar على أندرويد 10+، ونفس المسار على الإصدارات الأقدم)
 */
object BackupHelper {
    private const val FOLDER = "Daftar"
    private const val MIRROR = "mirror.json"
    private const val PREFS = "daftar_prefs"
    private const val KEY_RUN = "first_run_done"
    private val io = Executors.newSingleThreadExecutor()

    fun folderLabel(): String = "Documents/$FOLDER"

    fun isFirstRun(ctx: Context): Boolean =
        !ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getBoolean(KEY_RUN, false)

    fun markRun(ctx: Context) {
        ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putBoolean(KEY_RUN, true).apply()
    }

    fun saveMirror(ctx: Context, json: String) {
        io.execute {
            try {
                File(ctx.filesDir, MIRROR).writeText(json)
            } catch (e: Exception) {
            }
        }
    }

    fun readMirror(ctx: Context): String? = try {
        val f = File(ctx.filesDir, MIRROR)
        if (f.exists()) f.readText() else null
    } catch (e: Exception) {
        null
    }

    private fun today(): String = SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date())

    /** يُنشئ المجلد عند أول تشغيل بعد التثبيت (بملف تعريفي صغير) */
    fun ensureFolder(ctx: Context) {
        io.execute {
            try {
                val marker = File(ctx.filesDir, "folder_ready")
                if (marker.exists()) return@execute
                val ok = writeBytes(
                    ctx, "اقرأني.txt", "text/plain",
                    "مجلد النسخ الاحتياطي اليومي لتطبيق دفتر حساباتي.\nتحفظ فيه نسخة تلقائية كل يوم باسم: daftar-backup-YYYY-MM-DD.json\n".toByteArray(Charsets.UTF_8)
                )
                if (ok) marker.writeText("1")
            } catch (e: Exception) {
            }
        }
    }

    fun saveDailyBackup(ctx: Context, json: String): Boolean {
        return try {
            writeBytes(ctx, "daftar-backup-${today()}.json", "application/json", json.toByteArray(Charsets.UTF_8))
        } catch (e: Exception) {
            false
        }
    }

    fun saveDownload(ctx: Context, name: String, mime: String, base64: String): Boolean {
        return try {
            val bytes = Base64.decode(base64, Base64.DEFAULT)
            writeBytes(ctx, name, mime.ifEmpty { "application/octet-stream" }, bytes)
        } catch (e: Exception) {
            false
        }
    }

    @Synchronized
    private fun writeBytes(ctx: Context, name: String, mime: String, bytes: ByteArray): Boolean {
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            val resolver = ctx.contentResolver
            val collection = MediaStore.Files.getContentUri("external")
            val relPath = Environment.DIRECTORY_DOCUMENTS + "/" + FOLDER + "/"
            try {
                val existing = findExisting(ctx, name, relPath)
                if (existing != null) {
                    resolver.openOutputStream(existing, "wt")?.use { it.write(bytes) }
                    return true
                }
                val values = ContentValues().apply {
                    put(MediaStore.MediaColumns.DISPLAY_NAME, name)
                    put(MediaStore.MediaColumns.MIME_TYPE, mime)
                    put(MediaStore.MediaColumns.RELATIVE_PATH, relPath)
                    put(MediaStore.MediaColumns.IS_PENDING, 1)
                }
                val uri = resolver.insert(collection, values) ?: return false
                resolver.openOutputStream(uri)?.use { it.write(bytes) }
                val done = ContentValues().apply { put(MediaStore.MediaColumns.IS_PENDING, 0) }
                resolver.update(uri, done, null, null)
                true
            } catch (e: Exception) {
                false
            }
        } else {
            try {
                val dir = File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOCUMENTS), FOLDER)
                if (!dir.exists()) dir.mkdirs()
                val f = File(dir, name)
                f.writeBytes(bytes)
                MediaScannerConnection.scanFile(ctx, arrayOf(f.absolutePath), arrayOf(mime), null)
                true
            } catch (e: Exception) {
                false
            }
        }
    }

    private fun findExisting(ctx: Context, name: String, relPath: String): Uri? {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) return null
        return try {
            val collection = MediaStore.Files.getContentUri("external")
            val projection = arrayOf(MediaStore.MediaColumns._ID)
            val sel = "${MediaStore.MediaColumns.DISPLAY_NAME}=? AND ${MediaStore.MediaColumns.RELATIVE_PATH}=?"
            ctx.contentResolver.query(collection, projection, sel, arrayOf(name, relPath), null)?.use { c ->
                if (c.moveToFirst()) Uri.withAppendedPath(collection, c.getLong(0).toString()) else null
            }
        } catch (e: Exception) {
            null
        }
    }
}
