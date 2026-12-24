package com.nexa.app

import android.app.Activity
import android.os.Bundle
import android.text.InputType
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import com.nexa.sdk.NexaClient
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.withContext

class MainActivity : Activity() {
    private lateinit var page: LinearLayout
    private lateinit var apiUrl: EditText
    private lateinit var email: EditText
    private lateinit var password: EditText
    private lateinit var output: TextView
    private lateinit var submitButton: Button
    private lateinit var modeButton: Button
    private var registerMode = false

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        page = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(40, 48, 40, 32)
        }
        val scroll = ScrollView(this).apply { addView(page) }
        page.addView(TextView(this).apply {
            text = "Nexa Backend"
            textSize = 28f
        })
        page.addView(TextView(this).apply {
            text = "أدخل رابط خادم Nexa الحقيقي لإدارة مشاريعك."
            textSize = 14f
        })
        apiUrl = field("رابط API الحقيقي وينتهي بـ /api/v1", "")
        email = field("البريد الإلكتروني", "").apply {
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_EMAIL_ADDRESS
        }
        password = field("كلمة المرور (8 أحرف على الأقل)", "").apply {
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_PASSWORD
        }
        submitButton = Button(this).apply {
            text = "تسجيل الدخول"
            setOnClickListener { submitAuth() }
        }
        page.addView(submitButton)
        modeButton = Button(this).apply {
            text = "ليس لديك حساب؟ إنشاء حساب"
            setOnClickListener {
                registerMode = !registerMode
                submitButton.text = if (registerMode) "إنشاء حساب" else "تسجيل الدخول"
                modeButton.text = if (registerMode) "لديك حساب؟ تسجيل الدخول" else "ليس لديك حساب؟ إنشاء حساب"
                output.text = ""
            }
        }
        page.addView(modeButton)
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
            setSingleLine(true)
        }
        page.addView(input)
        return input
    }

    private fun submitAuth() {
        val base = apiUrl.text.toString().trim().trimEnd('/')
        val userEmail = email.text.toString().trim()
        val userPassword = password.text.toString()
        if (!base.startsWith("https://") || !base.endsWith("/api/v1")) {
            output.text = "أدخل رابط خادم منشوراً وآمناً بصيغة https://your-api-domain/api/v1. لا تستخدم رابطاً تجريبياً."
            return
        }
        if (userEmail.isBlank() || userPassword.length < 8) {
            output.text = "أدخل البريد الإلكتروني وكلمة مرور من 8 أحرف على الأقل."
            return
        }
        submitButton.isEnabled = false
        modeButton.isEnabled = false
        output.text = "جارٍ الاتصال بالخادم…"
        Thread {
            val result = runCatching {
                runBlocking {
                    withContext(Dispatchers.IO) {
                        val client = NexaClient(base)
                        if (registerMode) {
                            client.register(userEmail, userPassword)
                            "تم إنشاء الحساب. افتح رسالة تأكيد البريد الإلكتروني، ثم ارجع وسجّل الدخول."
                        } else {
                            client.login(userEmail, userPassword)
                            val projects = client.projects()
                            if (projects.isEmpty()) "تم تسجيل الدخول بنجاح. لا توجد مشاريع بعد."
                            else "مشاريعك:\\n" + projects.joinToString("\\n") { "• ${it.name} (${it.slug})" }
                        }
                    }
                }
            }
            runOnUiThread {
                submitButton.isEnabled = true
                modeButton.isEnabled = true
                output.text = result.fold(
                    onSuccess = { it },
                    onFailure = { "تعذر الاتصال: ${it.message ?: "خطأ غير معروف"}. تحقق من رابط API وإعداد الخادم." }
                )
            }
        }.start()
    }
}
