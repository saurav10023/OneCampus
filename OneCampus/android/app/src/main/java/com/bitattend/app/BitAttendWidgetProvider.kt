package com.bitattend.app

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.os.Bundle
import android.util.TypedValue
import android.view.View
import android.widget.RemoteViews
import androidx.core.content.ContextCompat
import org.json.JSONArray
import org.json.JSONObject

class BitAttendWidgetProvider : AppWidgetProvider() {

  override fun onReceive(context: Context, intent: Intent) {
    super.onReceive(context, intent)
    if (intent.action == ACTION_REFRESH) {
      updateAll(context)
    }
  }

  override fun onUpdate(context: Context, appWidgetManager: AppWidgetManager, appWidgetIds: IntArray) {
    for (appWidgetId in appWidgetIds) {
      val options = try {
        appWidgetManager.getAppWidgetOptions(appWidgetId)
      } catch (_: Exception) {
        null
      }
      renderWidget(context, appWidgetManager, appWidgetId, options)
    }
  }

  override fun onAppWidgetOptionsChanged(
    context: Context,
    appWidgetManager: AppWidgetManager,
    appWidgetId: Int,
    newOptions: Bundle
  ) {
    super.onAppWidgetOptionsChanged(context, appWidgetManager, appWidgetId, newOptions)
    renderWidget(context, appWidgetManager, appWidgetId, newOptions)
  }

  companion object {
    const val ACTION_REFRESH = "com.bitattend.app.ACTION_WIDGET_REFRESH"

    private val ROW_IDS = intArrayOf(
      R.id.widget_subj_row_0,
      R.id.widget_subj_row_1,
      R.id.widget_subj_row_2,
      R.id.widget_subj_row_3
    )
    private val NAME_IDS = intArrayOf(
      R.id.widget_subj_name_0,
      R.id.widget_subj_name_1,
      R.id.widget_subj_name_2,
      R.id.widget_subj_name_3
    )
    private val VAL_IDS = intArrayOf(
      R.id.widget_subj_val_0,
      R.id.widget_subj_val_1,
      R.id.widget_subj_val_2,
      R.id.widget_subj_val_3
    )

    fun updateAll(context: Context) {
      try {
        val manager = AppWidgetManager.getInstance(context)
        val component = ComponentName(context, BitAttendWidgetProvider::class.java)
        val ids = manager.getAppWidgetIds(component)
        for (appWidgetId in ids) {
          val options = try {
            manager.getAppWidgetOptions(appWidgetId)
          } catch (_: Exception) {
            null
          }
          renderWidget(context, manager, appWidgetId, options)
        }
      } catch (_: Exception) {
      }
    }

    private fun toneColor(context: Context, tone: String): Int = when (tone) {
      "ok" -> Color.parseColor("#10B981")
      "warn" -> Color.parseColor("#F59E0B")
      "bad" -> Color.parseColor("#F43F5E")
      "brand" -> ContextCompat.getColor(context, R.color.widget_accent)
      else -> ContextCompat.getColor(context, R.color.widget_muted)
    }

    private fun renderWidget(
      context: Context,
      appWidgetManager: AppWidgetManager,
      appWidgetId: Int,
      options: Bundle?
    ) {
      try {
        val prefs = context.getSharedPreferences(WidgetBridgeModule.PREFS_NAME, Context.MODE_PRIVATE)
        val raw = prefs.getString(WidgetBridgeModule.KEY_PAYLOAD, null)

        var setupName = "BitAttend"
        var mustCount = 0
        var shouldCount = 0
        var hasAttendance = false
        var overallPctText = ""
        var overallTone = "brand"
        var nextEyebrow = "UP NEXT"
        var nextEyebrowTone = "brand"
        var nextBadge = ""
        var nextBadgeTone = "neutral"
        var nextTime = ""
        var nextTitle = "Open BitAttend"
        var nextMeta = "Tap to view today's schedule"
        var pendingText = "All classes marked today"
        var subjects = JSONArray()

        if (!raw.isNullOrEmpty()) {
          try {
            val json = JSONObject(raw)
            setupName = json.optString("setupName", setupName)
            mustCount = json.optInt("mustCount", 0)
            shouldCount = json.optInt("shouldCount", 0)
            hasAttendance = json.optBoolean("hasAttendance", false)
            overallPctText = json.optString("overallPctText", "")
            overallTone = json.optString("overallTone", "brand")
            nextEyebrow = json.optString("nextEyebrow", nextEyebrow)
            nextEyebrowTone = json.optString("nextEyebrowTone", "brand")
            nextBadge = json.optString("nextBadge", nextBadge)
            nextBadgeTone = json.optString("nextBadgeTone", nextBadgeTone)
            nextTime = json.optString("nextTime", nextTime)
            nextTitle = json.optString("nextClassTitle", nextTitle)
            nextMeta = json.optString("nextClassMeta", nextMeta)
            pendingText = json.optString("pendingText", pendingText)
            subjects = json.optJSONArray("subjects") ?: JSONArray()
          } catch (_: Exception) {
          }
        }

        val minHeight = options?.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, 110) ?: 110
        val minWidth = options?.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 250) ?: 250
        val showFooter = minHeight >= 100
        val maxSubjects = when {
          minHeight >= 190 -> 4
          minHeight >= 150 -> 3
          minHeight >= 118 -> 2
          else -> 0
        }
        val isCompactWidth = minWidth < 185

        val launchIntent = Intent(context, MainActivity::class.java).apply {
          flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
        }
        val pendingIntent = PendingIntent.getActivity(
          context,
          0,
          launchIntent,
          PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val refreshIntent = Intent(context, BitAttendWidgetProvider::class.java).apply {
          action = ACTION_REFRESH
        }
        val refreshPending = PendingIntent.getBroadcast(
          context,
          1,
          refreshIntent,
          PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val views = RemoteViews(context.packageName, R.layout.widget_bitattend).apply {
          setTextViewText(R.id.widget_setup_name, setupName)

          if (overallPctText.isNotEmpty()) {
            setViewVisibility(R.id.widget_overall_pct, View.VISIBLE)
            setTextViewText(R.id.widget_overall_pct, overallPctText)
            setTextColor(R.id.widget_overall_pct, toneColor(context, overallTone))
          } else {
            setViewVisibility(R.id.widget_overall_pct, View.GONE)
          }

          if (mustCount > 0) {
            setViewVisibility(R.id.widget_badge_must, View.VISIBLE)
            setTextViewText(R.id.widget_badge_must, if (isCompactWidth) "$mustCount Must" else "$mustCount Critical")
          } else {
            setViewVisibility(R.id.widget_badge_must, View.GONE)
          }

          if (shouldCount > 0 && !isCompactWidth) {
            setViewVisibility(R.id.widget_badge_should, View.VISIBLE)
            setTextViewText(R.id.widget_badge_should, "$shouldCount Should")
          } else {
            setViewVisibility(R.id.widget_badge_should, View.GONE)
          }

          if (hasAttendance && mustCount == 0 && shouldCount == 0) {
            setViewVisibility(R.id.widget_badge_ok, View.VISIBLE)
          } else {
            setViewVisibility(R.id.widget_badge_ok, View.GONE)
          }

          setTextViewText(R.id.widget_eyebrow, nextEyebrow)
          setTextColor(R.id.widget_eyebrow, toneColor(context, nextEyebrowTone))
          setTextViewText(R.id.widget_next_time, nextTime)
          if (nextBadge.isNotEmpty()) {
            setViewVisibility(R.id.widget_next_badge, View.VISIBLE)
            setTextViewText(R.id.widget_next_badge, "· $nextBadge")
            setTextColor(R.id.widget_next_badge, toneColor(context, nextBadgeTone))
          } else {
            setViewVisibility(R.id.widget_next_badge, View.GONE)
          }
          setTextViewText(R.id.widget_next_title, nextTitle)
          setTextViewText(R.id.widget_next_meta, nextMeta)
          setTextViewTextSize(
            R.id.widget_next_title,
            TypedValue.COMPLEX_UNIT_SP,
            if (isCompactWidth) 14f else 15.5f
          )

          val shownSubjects = minOf(maxSubjects, subjects.length())
          setViewVisibility(R.id.widget_subjects_box, if (shownSubjects > 0) View.VISIBLE else View.GONE)
          for (i in ROW_IDS.indices) {
            if (i < shownSubjects) {
              val item = subjects.optJSONObject(i)
              val sName = item?.optString("name", "") ?: ""
              val sVal = item?.optString("value", "") ?: ""
              val sTone = item?.optString("tone", "neutral") ?: "neutral"
              setViewVisibility(ROW_IDS[i], View.VISIBLE)
              setTextViewText(NAME_IDS[i], sName)
              setTextViewText(VAL_IDS[i], sVal)
              setTextColor(VAL_IDS[i], toneColor(context, sTone))
            } else {
              setViewVisibility(ROW_IDS[i], View.GONE)
            }
          }

          setViewVisibility(R.id.widget_footer, if (showFooter) View.VISIBLE else View.GONE)
          setTextViewText(R.id.widget_pending_label, pendingText)
          setOnClickPendingIntent(R.id.widget_refresh_btn, refreshPending)
          setOnClickPendingIntent(R.id.widget_root, pendingIntent)
        }
        appWidgetManager.updateAppWidget(appWidgetId, views)
      } catch (_: Exception) {
        // Safe minimal fallback so launchers never display "Error occurred while loading"
        try {
          val fallback = RemoteViews(context.packageName, R.layout.widget_bitattend)
          appWidgetManager.updateAppWidget(appWidgetId, fallback)
        } catch (_: Exception) {
        }
      }
    }
  }
}
