package com.sooforce.footballbrain

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import androidx.work.Constraints
import androidx.work.CoroutineWorker
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.NetworkType
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone
import java.util.concurrent.TimeUnit

/**
 * "A friend beat you" notifications. About once an hour (when online) the app asks the
 * game's database whether someone overtook you today in one of your friends leagues, or
 * beat your score in a head-to-head room. Only public leaderboard data is read.
 */
object Rivals {
    private const val PREFS = "rivals"
    private const val CHANNEL = "rivals"
    private const val WORK = "rivals-check"

    /** Saved by the game: database address, public key, your player code, rooms and leagues. */
    fun save(ctx: Context, json: String, enabled: Boolean) {
        val p = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString("cfg", json).putBoolean("on", enabled)
        if (!ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).contains("since")) p.putLong("since", System.currentTimeMillis())
        p.apply()
        schedule(ctx)
    }

    fun schedule(ctx: Context) {
        val on = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getBoolean("on", false)
        val wm = WorkManager.getInstance(ctx)
        if (!on) { wm.cancelUniqueWork(WORK); return }
        val req = PeriodicWorkRequestBuilder<RivalsWorker>(15, TimeUnit.MINUTES)
            .setConstraints(Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build())
            .build()
        wm.enqueueUniquePeriodicWork(WORK, ExistingPeriodicWorkPolicy.UPDATE, req)
    }

    private fun iso(ms: Long): String =
        SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss'Z'", Locale.US).apply { timeZone = TimeZone.getTimeZone("UTC") }.format(Date(ms))

    private fun post(cfg: JSONObject, fn: String, body: JSONObject): String? {
        val conn = (URL(cfg.getString("url") + "/rest/v1/rpc/" + fn).openConnection() as HttpURLConnection).apply {
            requestMethod = "POST"
            connectTimeout = 15000
            readTimeout = 15000
            doOutput = true
            setRequestProperty("apikey", cfg.getString("apikey"))
            setRequestProperty("Content-Type", "application/json")
        }
        conn.outputStream.use { it.write(body.toString().toByteArray()) }
        val ok = conn.responseCode in 200..299
        val text = if (ok) conn.inputStream.bufferedReader().use { it.readText() } else null
        conn.disconnect()
        return text
    }

    /** Friends' challenges and answers (Spectrum): the player's private inbox. */
    private fun checkInbox(ctx: Context, cfg: JSONObject) {
        val token = cfg.optString("inbox")
        if (token.isEmpty()) return
        val prefs = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        val since = prefs.getLong("inboxSince", System.currentTimeMillis() - 24 * 3600 * 1000L)
        val now = System.currentTimeMillis()
        val text = post(cfg, "inbox_fetch", JSONObject().put("p_token", token).put("p_since", iso(since)).put("p_app", true)) ?: return
        prefs.edit().putLong("inboxSince", now).apply()
        val rows = JSONArray(text)
        for (i in 0 until rows.length()) {
            val n = rows.getJSONObject(i)
            notify(ctx, ("inbox" + n.optLong("id")).hashCode(), n.optString("title"), n.optString("body"), n.optString("link", "#/"))
        }
    }

    fun check(ctx: Context) {
        val prefs = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        if (!prefs.getBoolean("on", false)) return
        val cfg = JSONObject(prefs.getString("cfg", null) ?: return)
        runCatching { checkInbox(ctx, cfg) }
        val since = prefs.getLong("since", System.currentTimeMillis())
        val now = System.currentTimeMillis()
        val body = JSONObject()
            .put("p_key", cfg.getString("key"))
            .put("p_rooms", cfg.optJSONArray("rooms") ?: JSONArray())
            .put("p_leagues", cfg.optJSONArray("leagues") ?: JSONArray())
            .put("p_since", iso(since))
        val conn = (URL(cfg.getString("url") + "/rest/v1/rpc/beaten_since").openConnection() as HttpURLConnection).apply {
            requestMethod = "POST"
            connectTimeout = 15000
            readTimeout = 15000
            doOutput = true
            setRequestProperty("apikey", cfg.getString("apikey"))
            setRequestProperty("Content-Type", "application/json")
        }
        conn.outputStream.use { it.write(body.toString().toByteArray()) }
        if (conn.responseCode !in 200..299) { conn.disconnect(); return }
        val rows = JSONArray(conn.inputStream.bufferedReader().use { it.readText() })
        conn.disconnect()
        prefs.edit().putLong("since", now).apply()
        val told = prefs.getStringSet("told", emptySet())!!.toMutableSet()
        val today = SimpleDateFormat("yyyyMMdd", Locale.US).format(Date())
        for (i in 0 until rows.length()) {
            val r = rows.getJSONObject(i)
            val kind = r.optString("kind")
            val code = r.optString("code")
            val nick = r.optString("nick")
            val tag = "$today:$kind:$code:$nick"
            if (!told.add(tag)) continue // one alert per rival, per league or room, per day
            if (kind == "room") notify(ctx, tag.hashCode(), "$nick beat your score", "In your head-to-head room $code. Fancy a rematch?", "#/h2h/$code")
            else notify(ctx, tag.hashCode(), "$nick passed you today", "In ${r.optString("name", "your league")}. There's still time to answer back.", "#/leagues/$code")
        }
        prefs.edit().putStringSet("told", told.filter { it.startsWith(today) }.toSet()).apply()
    }

    private fun notify(ctx: Context, id: Int, title: String, text: String, page: String) {
        if (Build.VERSION.SDK_INT >= 33 &&
            ContextCompat.checkSelfPermission(ctx, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
        ) return
        if (Build.VERSION.SDK_INT >= 26) {
            ctx.getSystemService(NotificationManager::class.java)
                .createNotificationChannel(NotificationChannel(CHANNEL, "Friends and rivals", NotificationManager.IMPORTANCE_DEFAULT))
        }
        val open = PendingIntent.getActivity(
            ctx, id,
            Intent(ctx, MainActivity::class.java).setData(Uri.parse("https://sooforce.github.io/football-games/$page")).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )
        val n = NotificationCompat.Builder(ctx, CHANNEL)
            .setSmallIcon(R.drawable.ic_stat_ball)
            .setContentTitle(title)
            .setContentText(text)
            .setStyle(NotificationCompat.BigTextStyle().bigText(text))
            .setContentIntent(open)
            .setAutoCancel(true)
            .build()
        runCatching { NotificationManagerCompat.from(ctx).notify(id, n) }
    }
}

class RivalsWorker(ctx: Context, params: WorkerParameters) : CoroutineWorker(ctx, params) {
    override suspend fun doWork(): Result {
        runCatching { Rivals.check(applicationContext) }
        return Result.success()
    }
}
