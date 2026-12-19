
package com.focusunlock.android.network

import retrofit2.Response
import retrofit2.http.GET
import retrofit2.http.Header

data class DashboardResponse(
    val progress: DashboardProgress?,
    val profile: DashboardProfile?
)

data class DashboardProgress(
    val isUnlocked: Boolean?,
    val weightedCompletion: Double?,
    val dailyTarget: Double?,
    val remainingEntertainmentMinutes: Double?
)

data class DashboardProfile(
    val rewardPoints: Int?
)

interface DashboardApi {

    @GET("api/dashboard/")
    suspend fun getDashboard(
        @Header("Authorization") token: String
    ): Response<DashboardResponse>
}
