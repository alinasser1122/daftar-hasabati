package com.example.daftar

import android.content.Context
import androidx.work.Worker
import androidx.work.WorkerParameters

/** نسخة احتياطية يومية تلقائية من آخر بيانات محفوظة إلى مجلد Daftar */
class BackupWorker(appContext: Context, params: WorkerParameters) : Worker(appContext, params) {
    override fun doWork(): Result {
        val ctx = applicationContext
        val json = BackupHelper.readMirror(ctx) ?: return Result.success()
        val ok = BackupHelper.saveDailyBackup(ctx, json)
        return if (ok) Result.success() else Result.retry()
    }
}
