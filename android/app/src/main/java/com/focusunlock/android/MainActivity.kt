
package com.focusunlock.android

import android.content.Intent
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.platform.LocalContext
import com.focusunlock.android.ui.theme.FocusUnlockAndroidTheme
import kotlinx.coroutines.launch

private val Purple = Color(0xFF7139D8)
private val DeepPurple = Color(0xFF38205F)
private val Background = Color(0xFFF7F6FC)
private val Green = Color(0xFF24B47E)

data class InstalledApp(
    val name: String,
    val packageName: String
)

class MainActivity : ComponentActivity() {

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        setContent {
            FocusUnlockAndroidTheme {
                FocusUnlockApp()
            }
        }
    }
}

@Composable
fun FocusUnlockApp() {

    val context = LocalContext.current

    val preferences = remember {
        context.getSharedPreferences(
            "focus_unlock_preferences",
            android.content.Context.MODE_PRIVATE
        )
    }

    val savedToken = remember {
        preferences.getString("auth_token", null)
    }

    var currentScreen by remember {
        mutableStateOf(
            if (savedToken != null) "dashboard" else "login"
        )
    }

    var isLoggedIn by remember {
        mutableStateOf(savedToken != null)
    }

    var isLoading by remember {
        mutableStateOf(false)
    }

    var errorMessage by remember {
        mutableStateOf<String?>(null)
    }

    var dashboardData by remember {
        mutableStateOf<com.focusunlock.android.network.DashboardResponse?>(null)
    }

    var dashboardLoading by remember {
        mutableStateOf(false)
    }

    var dashboardError by remember {
        mutableStateOf<String?>(null)
    }

    val authRepository = remember {
        AuthRepository()
    }

    val dashboardRepository = remember {
        DashboardRepository()
    }

    val coroutineScope = rememberCoroutineScope()

    fun refreshDashboard() {

        coroutineScope.launch {

            dashboardLoading = true
            dashboardError = null

            try {

                val token = preferences.getString(
                    "auth_token",
                    null
                ) ?: throw Exception("Please sign in again.")

                dashboardData =
                    dashboardRepository.getDashboard(token)

            } catch (exception: Exception) {

                dashboardError =
                    exception.message ?: "Unable to load dashboard."

            } finally {

                dashboardLoading = false

            }
        }
    }

    // Automatically load dashboard when an existing login is found.
    LaunchedEffect(savedToken) {
        if (savedToken != null) {
            refreshDashboard()
        }
    }

    Surface(
        modifier = Modifier.fillMaxSize(),
        color = Background
    ) {

        if (!isLoggedIn) {

            LoginScreen(

                onLogin = { email, password ->

                    coroutineScope.launch {

                        isLoading = true
                        errorMessage = null

                        try {

                            val response = authRepository.login(
                                email.trim(),
                                password
                            )

                            preferences.edit()
                                .putString("auth_token", response.token)
                                .apply()

                            isLoggedIn = true
                            currentScreen = "dashboard"

                            refreshDashboard()

                        } catch (exception: Exception) {

                            errorMessage =
                                exception.message
                                    ?: "Unable to connect to server."

                        } finally {

                            isLoading = false

                        }
                    }
                },

                isLoading = isLoading,
                errorMessage = errorMessage
            )

        } else {

            when (currentScreen) {

                "dashboard" -> {

                    DashboardScreen(

                        onSelectApps = {
                            currentScreen = "apps"
                        },

                        dashboardData = dashboardData,

                        isLoading = dashboardLoading,

                        errorMessage = dashboardError,

                        onRefresh = {
                            refreshDashboard()
                        }
                    )
                }

                "apps" -> {

                    AppSetupScreen(
                        onBack = {
                            currentScreen = "dashboard"
                        }
                    )
                }
            }
        }
    }
}



@Composable
fun DashboardScreen(
    onSelectApps: () -> Unit,
    dashboardData: com.focusunlock.android.network.DashboardResponse?,
    isLoading: Boolean,
    errorMessage: String?,
    onRefresh: () -> Unit
) {
    val context = LocalContext.current

    val preferences = remember {
        context.getSharedPreferences(
            "focus_unlock_preferences",
            android.content.Context.MODE_PRIVATE
        )
    }

    var focusActive by remember {
        mutableStateOf(
            preferences.getBoolean("focus_active", false)
        )
    }

    var focusMessage by remember {
        mutableStateOf<String?>(null)
    }

    var savingSession by remember {
        mutableStateOf(false)
    }

    val coroutineScope = rememberCoroutineScope()
    val focusRepository = remember { FocusRepository() }

    val progress = dashboardData?.progress
    val completion = progress?.weightedCompletion ?: 0.0

    val percentage = (
            if (completion <= 1.0) completion * 100
            else completion
            ).toInt().coerceIn(0, 100)

    val entertainmentMinutes =
        progress?.remainingEntertainmentMinutes?.toInt()

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(20.dp)
    ) {

        Text(
            "FOCUS UNLOCK",
            color = Purple,
            fontSize = 14.sp,
            fontWeight = FontWeight.Bold
        )

        Spacer(modifier = Modifier.height(10.dp))

        Text(
            "Stay focused.",
            fontSize = 30.sp,
            fontWeight = FontWeight.Bold,
            color = DeepPurple
        )

        Text(
            "Earn your entertainment time.",
            color = Color.Gray,
            fontSize = 15.sp
        )

        Spacer(modifier = Modifier.height(20.dp))

        Button(
            onClick = onRefresh,
            enabled = !isLoading,
            colors = ButtonDefaults.buttonColors(
                containerColor = Purple
            )
        ) {
            Text(
                if (isLoading) "Refreshing..."
                else "Refresh dashboard"
            )
        }

        if (errorMessage != null) {
            Text(
                errorMessage,
                color = Color.Red,
                fontSize = 13.sp
            )
        }

        Spacer(modifier = Modifier.height(15.dp))

        Card(
            modifier = Modifier.fillMaxWidth(),
            colors = CardDefaults.cardColors(
                containerColor = DeepPurple
            ),
            shape = RoundedCornerShape(22.dp)
        ) {
            Column(modifier = Modifier.padding(22.dp)) {

                Text(
                    "YOUR TASK PROGRESS",
                    color = Color.White.copy(alpha = 0.8f),
                    fontSize = 13.sp
                )

                Spacer(modifier = Modifier.height(12.dp))

                Text(
                    if (dashboardData == null) "--"
                    else "$percentage%",
                    color = Color.White,
                    fontSize = 42.sp,
                    fontWeight = FontWeight.Bold
                )

                LinearProgressIndicator(
                    progress = { percentage / 100f },
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(8.dp),
                    color = Color(0xFFB99AFF),
                    trackColor = Color.White.copy(alpha = 0.2f)
                )

                Spacer(modifier = Modifier.height(10.dp))

                Text(
                    if (dashboardData == null)
                        "Loading your account progress..."
                    else
                        "Your website task progress is synchronized.",
                    color = Color.White.copy(alpha = 0.8f),
                    fontSize = 12.sp
                )
            }
        }

        Spacer(modifier = Modifier.height(20.dp))

        Text(
            "Your Focus",
            fontSize = 21.sp,
            fontWeight = FontWeight.Bold,
            color = DeepPurple
        )

        Spacer(modifier = Modifier.height(12.dp))

        Card(
            modifier = Modifier.fillMaxWidth(),
            colors = CardDefaults.cardColors(
                containerColor = Color.White
            ),
            shape = RoundedCornerShape(18.dp)
        ) {

            Column(modifier = Modifier.padding(18.dp)) {

                Text(
                    "Focus mode",
                    fontWeight = FontWeight.Bold,
                    fontSize = 17.sp
                )

                Spacer(modifier = Modifier.height(6.dp))

                Text(
                    "Configure which apps distract you.",
                    color = Color.Gray,
                    fontSize = 13.sp
                )

                Spacer(modifier = Modifier.height(15.dp))

                Button(
                    onClick = onSelectApps,
                    modifier = Modifier.fillMaxWidth(),
                    colors = ButtonDefaults.buttonColors(
                        containerColor = Purple
                    )
                ) {
                    Text("Set up app restrictions")
                }

                Spacer(modifier = Modifier.height(12.dp))

                Button(
                    enabled = !savingSession,
                    onClick = {

                        if (!focusActive) {

                            // START FOCUS SESSION
                            preferences.edit()
                                .putBoolean("focus_active", true)
                                .putLong(
                                    "focus_started_at",
                                    System.currentTimeMillis()
                                )
                                .apply()

                            focusActive = true
                            focusMessage = "Focus session started!"

                        } else {

                            // END FOCUS SESSION
                            val startTime = preferences.getLong(
                                "focus_started_at",
                                System.currentTimeMillis()
                            )

                            val elapsedMillis =
                                System.currentTimeMillis() - startTime

                            val actualMinutes =
                                (elapsedMillis / 60000L)
                                    .toInt()
                                    .coerceIn(0, 180)

                            val token = preferences.getString(
                                "auth_token",
                                null
                            )

                            preferences.edit()
                                .putBoolean("focus_active", false)
                                .remove("focus_started_at")
                                .apply()

                            focusActive = false

                            if (token == null) {

                                focusMessage =
                                    "Session ended, but please sign in again to save it."

                            } else {

                                coroutineScope.launch {

                                    savingSession = true
                                    focusMessage = "Saving focus session..."

                                    try {

                                        focusRepository.saveFocusSession(
                                            token = token,
                                            plannedMinutes = 25,
                                            actualMinutes = actualMinutes
                                        )

                                        focusMessage =
                                            "Focus session saved successfully! Duration: $actualMinutes minutes."

                                        onRefresh()

                                    } catch (exception: Exception) {

                                        focusMessage =
                                            "Unable to save session: ${exception.message}"

                                    } finally {

                                        savingSession = false

                                    }
                                }
                            }
                        }
                    },
                    modifier = Modifier.fillMaxWidth(),
                    colors = ButtonDefaults.buttonColors(
                        containerColor = if (focusActive)
                            Color(0xFFB7791F)
                        else
                            Green
                    )
                ) {
                    Text(
                        when {
                            savingSession -> "Saving Session..."
                            focusActive -> "End Focus Session"
                            else -> "Start Focus Session"
                        }
                    )
                }

                Text(
                    if (focusActive)
                        "Focus session is active."
                    else
                        "Focus session is currently inactive.",
                    color = if (focusActive) Green else Color.Gray,
                    fontSize = 12.sp
                )

                if (focusMessage != null) {
                    Spacer(modifier = Modifier.height(8.dp))

                    Text(
                        focusMessage!!,
                        color = Purple,
                        fontSize = 12.sp
                    )
                }
            }
        }

        Spacer(modifier = Modifier.height(18.dp))

        Card(
            modifier = Modifier.fillMaxWidth(),
            colors = CardDefaults.cardColors(
                containerColor = Color.White
            ),
            shape = RoundedCornerShape(18.dp)
        ) {

            Column(modifier = Modifier.padding(18.dp)) {

                Text(
                    "Entertainment Wallet",
                    fontWeight = FontWeight.Bold,
                    fontSize = 17.sp
                )

                Spacer(modifier = Modifier.height(8.dp))

                Text(
                    if (entertainmentMinutes == null)
                        "--"
                    else
                        "$entertainmentMinutes minutes",
                    color = Green,
                    fontWeight = FontWeight.Bold,
                    fontSize = 22.sp
                )

                Text(
                    "Remaining entertainment time from your account.",
                    color = Color.Gray,
                    fontSize = 13.sp
                )
            }
        }

        Spacer(modifier = Modifier.height(18.dp))

        Text(
            "Stay consistent. Your progress matters!",
            color = Purple,
            fontWeight = FontWeight.Medium,
            fontSize = 14.sp
        )
    }
}
@Composable
fun AppSetupScreen(onBack: () -> Unit) {

    val context = LocalContext.current
    val packageManager = context.packageManager

    val preferences = remember {
        context.getSharedPreferences(
            "focus_unlock_preferences",
            android.content.Context.MODE_PRIVATE
        )
    }

    val installedApps = remember {

        val intent = Intent(Intent.ACTION_MAIN).apply {
            addCategory(Intent.CATEGORY_LAUNCHER)
        }

        packageManager.queryIntentActivities(intent, 0)
            .mapNotNull { resolveInfo ->

                val activityInfo = resolveInfo.activityInfo
                    ?: return@mapNotNull null

                val packageName = activityInfo.packageName

                if (packageName == context.packageName) {
                    return@mapNotNull null
                }

                InstalledApp(
                    name = resolveInfo.loadLabel(packageManager).toString(),
                    packageName = packageName
                )
            }
            .distinctBy { it.packageName }
            .sortedBy { it.name.lowercase() }
    }

    val selectedApps = remember {

        val savedApps = preferences.getStringSet(
            "selected_apps",
            emptySet()
        ) ?: emptySet()

        mutableStateListOf<String>().apply {
            addAll(savedApps)
        }
    }

    fun saveSelection() {

        preferences.edit()
            .putStringSet("selected_apps", selectedApps.toSet())
            .apply()
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(20.dp)
    ) {

        TextButton(onClick = onBack) {
            Text("← Back", color = Purple)
        }

        Spacer(modifier = Modifier.height(12.dp))

        Text(
            "Choose distracting apps",
            fontSize = 27.sp,
            fontWeight = FontWeight.Bold,
            color = DeepPurple
        )

        Spacer(modifier = Modifier.height(8.dp))

        Text(
            "Select the apps you want Focus Unlock to restrict during focus sessions.",
            fontSize = 14.sp,
            color = Color.Gray
        )

        Spacer(modifier = Modifier.height(18.dp))

        Card(
            modifier = Modifier.fillMaxWidth(),
            colors = CardDefaults.cardColors(
                containerColor = DeepPurple
            ),
            shape = RoundedCornerShape(18.dp)
        ) {

            Column(modifier = Modifier.padding(18.dp)) {

                Text(
                    "SELECTED APPS",
                    color = Color.White.copy(alpha = 0.8f),
                    fontSize = 12.sp
                )

                Text(
                    "${selectedApps.size} apps selected",
                    color = Color.White,
                    fontSize = 24.sp,
                    fontWeight = FontWeight.Bold
                )
            }
        }

        Spacer(modifier = Modifier.height(18.dp))

        Text(
            "Installed applications",
            fontSize = 19.sp,
            fontWeight = FontWeight.Bold,
            color = DeepPurple
        )

        Spacer(modifier = Modifier.height(10.dp))

        if (installedApps.isEmpty()) {

            Text(
                "No launchable applications were found.",
                color = Color.Gray
            )
        }

        installedApps.forEach { app ->

            Card(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(vertical = 4.dp),
                colors = CardDefaults.cardColors(
                    containerColor = Color.White
                ),
                shape = RoundedCornerShape(14.dp)
            ) {

                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 14.dp, vertical = 8.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {

                    Column(
                        modifier = Modifier.weight(1f)
                    ) {

                        Text(
                            app.name,
                            fontWeight = FontWeight.SemiBold,
                            color = DeepPurple
                        )

                        Text(
                            app.packageName,
                            fontSize = 10.sp,
                            color = Color.Gray
                        )
                    }

                    Checkbox(
                        checked = selectedApps.contains(app.packageName),
                        onCheckedChange = { checked ->

                            if (checked) {

                                if (!selectedApps.contains(app.packageName)) {
                                    selectedApps.add(app.packageName)
                                }

                            } else {

                                selectedApps.remove(app.packageName)
                            }

                            saveSelection()
                        },
                        colors = CheckboxDefaults.colors(
                            checkedColor = Purple
                        )
                    )
                }
            }
        }

        Spacer(modifier = Modifier.height(18.dp))

        Text(
            "Your selections are saved automatically on this device.",
            color = Green,
            fontSize = 13.sp
        )

        Spacer(modifier = Modifier.height(12.dp))

        Text(
            "Selected apps are restricted only when the accessibility service is enabled and a focus session is active.",
            color = Color(0xFFB7791F),
            fontSize = 13.sp
        )
    }
}
