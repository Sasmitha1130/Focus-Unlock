
package com.focusunlock.android

import android.accessibilityservice.AccessibilityService
import android.content.Intent
import android.os.SystemClock
import android.util.Log
import android.view.accessibility.AccessibilityEvent

class FocusAccessibilityService : AccessibilityService() {

    private var lastBlockTime = 0L

    override fun onAccessibilityEvent(event: AccessibilityEvent?) {

        if (event?.eventType != AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED) {
            return
        }

        val openedPackage = event.packageName?.toString() ?: return

        if (openedPackage == packageName) {
            return
        }

        val preferences = getSharedPreferences(
            "focus_unlock_preferences",
            MODE_PRIVATE
        )

        val focusActive = preferences.getBoolean("focus_active", false)

        if (!focusActive) {
            return
        }

        val selectedApps = preferences.getStringSet(
            "selected_apps",
            emptySet()
        ) ?: emptySet()

        if (selectedApps.contains(openedPackage)) {

            val currentTime = SystemClock.elapsedRealtime()

            if (currentTime - lastBlockTime < 2000) {
                return
            }

            lastBlockTime = currentTime

            Log.d(
                "FocusUnlock",
                "Opening blocking screen for: $openedPackage"
            )

            try {
                val blockIntent = Intent(
                    this,
                    BlockActivity::class.java
                ).apply {
                    putExtra("blocked_app", openedPackage)

                    addFlags(
                        Intent.FLAG_ACTIVITY_NEW_TASK or
                                Intent.FLAG_ACTIVITY_CLEAR_TOP or
                                Intent.FLAG_ACTIVITY_SINGLE_TOP
                    )
                }

                startActivity(blockIntent)

            } catch (exception: Exception) {

                Log.e(
                    "FocusUnlock",
                    "Failed to open blocking screen",
                    exception
                )
            }
        }
    }

    override fun onInterrupt() {
        Log.d("FocusUnlock", "Accessibility service interrupted")
    }
}
