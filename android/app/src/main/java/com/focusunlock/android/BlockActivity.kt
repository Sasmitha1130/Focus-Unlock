
package com.focusunlock.android

import android.app.Activity
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

class BlockActivity : ComponentActivity() {

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        val blockedPackage = intent.getStringExtra("blocked_app")

        val blockedApp = if (blockedPackage != null) {
            try {
                val appInfo = packageManager.getApplicationInfo(
                    blockedPackage,
                    0
                )

                packageManager.getApplicationLabel(appInfo).toString()

            } catch (exception: Exception) {
                "Selected app"
            }
        } else {
            "Selected app"
        }

        setContent {
            BlockingScreen(
                appName = blockedApp,
                onReturn = {
                    finish()
                }
            )
        }
    }
}

@Composable
fun BlockingScreen(
    appName: String,
    onReturn: () -> Unit
) {
    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(Color(0xFFF7F6FC))
            .padding(24.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center
    ) {

        Text(
            text = "FOCUS UNLOCK",
            color = Color(0xFF7139D8),
            fontSize = 20.sp,
            fontWeight = FontWeight.Bold
        )

        Spacer(modifier = Modifier.height(35.dp))

        Text(
            text = "Stay focused!",
            color = Color(0xFF38205F),
            fontSize = 30.sp,
            fontWeight = FontWeight.Bold
        )

        Spacer(modifier = Modifier.height(16.dp))

        Text(
            text = "$appName is restricted during your Focus Session.",
            color = Color.DarkGray,
            fontSize = 17.sp
        )

        Spacer(modifier = Modifier.height(30.dp))

        Text(
            text = "Complete your tasks to earn entertainment time.",
            color = Color.Gray,
            fontSize = 14.sp
        )

        Spacer(modifier = Modifier.height(35.dp))

        Button(
            onClick = onReturn,
            colors = ButtonDefaults.buttonColors(
                containerColor = Color(0xFF7139D8)
            ),
            modifier = Modifier.fillMaxWidth(),
            shape = RoundedCornerShape(14.dp)
        ) {
            Text("Return to Focus Unlock")
        }
    }
}
