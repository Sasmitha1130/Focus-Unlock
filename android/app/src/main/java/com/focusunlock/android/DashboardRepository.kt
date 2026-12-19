
package com.focusunlock.android

import com.focusunlock.android.network.ApiClient
import com.focusunlock.android.network.DashboardApi
import com.focusunlock.android.network.DashboardResponse

class DashboardRepository {

    private val dashboardApi =
        ApiClient.retrofit.create(DashboardApi::class.java)

    suspend fun getDashboard(token: String): DashboardResponse {

        val response = dashboardApi.getDashboard(
            "Bearer $token"
        )

        if (!response.isSuccessful) {
            throw Exception(
                "Dashboard loading failed: ${response.code()} - " +
                        response.errorBody()?.string()
            )
        }

        return response.body()
            ?: throw Exception("Empty dashboard response")
    }
}
