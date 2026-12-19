package com.focusunlock.android

import com.focusunlock.android.network.ApiClient
import com.focusunlock.android.network.FocusApi
import com.focusunlock.android.network.FocusSessionRequest

class FocusRepository {

    private val focusApi =
        ApiClient.retrofit.create(FocusApi::class.java)

    suspend fun saveFocusSession(
        token: String,
        plannedMinutes: Int,
        actualMinutes: Int
    ) {
        val request = FocusSessionRequest(
            taskId = null,
            mode = "CUSTOM",
            plannedMinutes = plannedMinutes,
            actualMinutes = actualMinutes,
            completed = actualMinutes >= 1
        )

        val response = focusApi.saveFocusSession(
            "Bearer $token",
            request
        )

        if (!response.isSuccessful) {
            throw Exception(
                "Focus session save failed: ${response.code()} - " +
                        response.errorBody()?.string()
            )
        }
    }
}