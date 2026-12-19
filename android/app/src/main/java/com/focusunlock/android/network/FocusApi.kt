package com.focusunlock.android.network

import retrofit2.Response
import retrofit2.http.Body
import retrofit2.http.Header
import retrofit2.http.POST

data class FocusSessionRequest(
    val taskId: String? = null,
    val mode: String = "CUSTOM",
    val plannedMinutes: Int,
    val actualMinutes: Int,
    val completed: Boolean
)

interface FocusApi {

    @POST("api/focus/sessions")
    suspend fun saveFocusSession(
        @Header("Authorization") token: String,
        @Body request: FocusSessionRequest
    ): Response<com.google.gson.JsonObject>
}