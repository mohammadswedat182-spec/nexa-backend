package com.nexa.app

import android.app.Activity
import android.os.Bundle
import android.view.ViewGroup
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import com.nexa.sdk.NexaClient
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.coroutines.runBlocking

class MainActivity : Activity() {
    private lateinit var apiUrl: EditText
    private lateinit var email: EditText
    private lateinit var password: EditText
    private lateinit var output: TextView
    private lateinit var loginButton: Button

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val page = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(40, 48, 40, 32)
        }
        val scroll = ScrollView(this).apply { addView(page) }
        page.addView(TextView(this).apply {
            text = "Nexa Backend"
            textSize = 28f
        })
        page.addView(TextView(this).apply {
            text = "Connect to your Nexa API to view your projects."
            textSize = 14f
        })
        apiUrl = field("API base URL", "https://your-domain.example/api/v1")
        email = field("Email address", "")
        password = field("Password", "").apply {
            inputType = android.text.InputType.TYPE_CLASS_TEXT or android.text.InputType.TYPE_TEXT_VARIATION_PASSWORD
        }
        loginButton = Button(this).apply {
            text = "Sign in"
            setOnClickListener { signIn() }
        }
        page.addView(loginButton)
        output = TextView(this).apply {
            textSize = 14f
            setPadding(0, 24, 0, 0)
        }
        page.addView(output)
        setContentView(scroll)
    }

    private fun field(hintText: String, initial: String): EditText {
        val input = EditText(this).apply {
            hint = hintText
            setText(initial)
            singleLine = true
        }
        (input.parent as? ViewGroup)?.removeView(input)
        val root = findViewById<ScrollView>(android.R.id.content)
        return input.also { /* Added by caller below. */ }.also {
            // Fields are attached to the page from the content container.
            (root?.getChildAt(0) as? LinearLayout)?.addView(it)
        }
    }

    private fun signIn() {
        val base = apiUrl.text.toString().trim()
        val userEmail = email.text.toString().trim()
        val userPassword = password.text.toString()
        if (!base.startsWith("https://") || userEmail.isBlank() || userPassword.isBlank()) {
            output.text = "Enter an HTTPS API URL, email and password."
            return
        }
        loginButton.isEnabled = false
        output.text = "Connecting…"
        Thread {
            val result = runCatching {
                runBlocking {
                    withContext(Dispatchers.IO) {
                        val client = NexaClient(base)
                        client.login(userEmail, userPassword)
                        client.projects()
                    }
                }
            }
            runOnUiThread {
                loginButton.isEnabled = true
                output.text = result.fold(
                    onSuccess = { projects ->
                        if (projects.isEmpty()) "Signed in successfully. No projects yet."
                        else "Your projects:\n" + projects.joinToString("\n") { "• ${it.name} (${it.slug})" }
                    },
                    onFailure = { "Could not connect: ${it.message ?: "Unknown error"}" }
                )
            }
        }.start()
    }
}
