
package com.focusunlock.android

import com.focusunlock.android.network.ApiClient
import com.focusunlock.android.network.AuthApi
import com.focusunlock.android.network.LoginRequest
import com.focusunlock.android.network.LoginResponse

class AuthRepository {

    private val authApi: AuthApi =
        ApiClient.retrofit.create(AuthApi::class.java)

    suspend fun login(
        email: String,
        password: String
    ): LoginResponse {

        val request = LoginRequest(
            email = email.trim(),
            password = password
        )

        val response = authApi.login(request)

        if (!response.isSuccessful) {
            val error = response.errorBody()?.string()

            throw Exception(
                "Login failed: ${response.code()} - $error"
            )
        }

        return response.body()
            ?: throw Exception("Server returned an empty response.")
    }
}
