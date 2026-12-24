package com.nexa.sdk

import kotlinx.coroutines.suspendCancellableCoroutine
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.MultipartBody
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.asRequestBody
import okhttp3.RequestBody.Companion.toRequestBody
import okhttp3.Response
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.io.IOException
import kotlin.coroutines.resume
import kotlin.coroutines.resumeWithException

data class NexaSession(val accessToken: String, val refreshToken: String, val tokenType: String, val expiresIn: Int)
data class NexaUser(val id: String, val email: String)
data class NexaProject(val id: String, val name: String, val slug: String)

class NexaException(val statusCode: Int, message: String) : IOException(message)

class NexaClient(
    baseUrl: String,
    private val http: OkHttpClient = OkHttpClient()
) {
    private val baseUrl = baseUrl.trimEnd('/')
    @Volatile var accessToken: String? = null

    init { require(baseUrl.startsWith("https://") || baseUrl.startsWith("http://localhost")) { "Use HTTPS outside local development" } }

    suspend fun register(email: String, password: String): NexaSession = auth("register", email, password)
    suspend fun login(email: String, password: String): NexaSession = auth("login", email, password)

    suspend fun refresh(refreshToken: String): NexaSession {
        val result = request("POST", "/auth/refresh", JSONObject().put("refreshToken", refreshToken))
        return result.toSession().also { accessToken = it.accessToken }
    }

    suspend fun me(): NexaUser {
        val json = request("GET", "/auth/me")
        return NexaUser(json.getString("id"), json.getString("email"))
    }

    suspend fun projects(): List<NexaProject> {
        val array = requestArray("GET", "/projects")
        return (0 until array.length()).map { i ->
            val p = array.getJSONObject(i)
            NexaProject(p.getString("id"), p.getString("name"), p.getString("slug"))
        }
    }

    suspend fun createProject(name: String, slug: String, description: String? = null): NexaProject {
        val body = JSONObject().put("name", name).put("slug", slug)
        if (description != null) body.put("description", description)
        val p = request("POST", "/projects", body)
        return NexaProject(p.getString("id"), p.getString("name"), p.getString("slug"))
    }

    suspend fun listDocuments(projectId: String, collection: String): JSONArray =
        requestArray("GET", "/projects/${segment(projectId)}/data/${segment(collection)}")

    suspend fun createDocument(projectId: String, collection: String, data: JSONObject): JSONObject =
        request("POST", "/projects/${segment(projectId)}/data/${segment(collection)}", JSONObject().put("data", data))

    suspend fun updateDocument(projectId: String, collection: String, documentId: String, data: JSONObject): JSONObject =
        request("PATCH", "/projects/${segment(projectId)}/data/${segment(collection)}/${segment(documentId)}", JSONObject().put("data", data))

    suspend fun deleteDocument(projectId: String, collection: String, documentId: String): JSONObject =
        request("DELETE", "/projects/${segment(projectId)}/data/${segment(collection)}/${segment(documentId)}")

    suspend fun upload(projectId: String, file: File, contentType: String = "application/octet-stream"): JSONObject {
        require(file.isFile && file.length() <= 10L * 1024 * 1024) { "File must exist and be at most 10 MB" }
        val part = MultipartBody.Builder().setType(MultipartBody.FORM)
            .addFormDataPart("file", file.name, file.asRequestBody(contentType.toMediaType())).build()
        return requestBody("POST", "/projects/${segment(projectId)}/storage", part)
    }

    private suspend fun auth(action: String, email: String, password: String): NexaSession {
        val session = request("POST", "/auth/$action", JSONObject().put("email", email).put("password", password)).toSession()
        accessToken = session.accessToken
        return session
    }

    private fun JSONObject.toSession() = NexaSession(
        getString("accessToken"), getString("refreshToken"),
        optString("tokenType", "Bearer"), optInt("expiresIn", 900)
    )

    private suspend fun request(method: String, path: String, json: JSONObject? = null): JSONObject {
        val body = json?.toString()?.toRequestBody("application/json".toMediaType())
        val builder = Request.Builder().url(baseUrl + path).method(method, if (method == "GET") null else body ?: ByteArray(0).toRequestBody(null))
        accessToken?.let { builder.header("Authorization", "Bearer $it") }
        return execute(builder.build()).use { response -> JSONObject(response.body?.string().orEmpty().ifBlank { "{}" }) }
    }

    private suspend fun requestArray(method: String, path: String): JSONArray {
        val builder = Request.Builder().url(baseUrl + path).get()
        accessToken?.let { builder.header("Authorization", "Bearer $it") }
        return execute(builder.build()).use { JSONArray(it.body?.string().orEmpty()) }
    }

    private suspend fun requestBody(method: String, path: String, body: okhttp3.RequestBody): JSONObject {
        val builder = Request.Builder().url(baseUrl + path).method(method, body)
        accessToken?.let { builder.header("Authorization", "Bearer $it") }
        return execute(builder.build()).use { JSONObject(it.body?.string().orEmpty()) }
    }

    private suspend fun execute(request: Request): Response = suspendCancellableCoroutine { continuation ->
        val call = http.newCall(request)
        continuation.invokeOnCancellation { call.cancel() }
        call.enqueue(object : okhttp3.Callback {
            override fun onFailure(call: okhttp3.Call, e: IOException) {
                if (continuation.isActive) continuation.resumeWithException(e)
            }
            override fun onResponse(call: okhttp3.Call, response: Response) {
                if (!continuation.isActive) { response.close(); return }
                if (!response.isSuccessful) {
                    val message = response.body?.string().orEmpty()
                    response.close()
                    continuation.resumeWithException(NexaException(response.code, message))
                } else continuation.resume(response)
            }
        })
    }

    private fun segment(value: String): String {
        require(value.isNotBlank()) { "Path values cannot be blank" }
        return java.net.URLEncoder.encode(value, Charsets.UTF_8.name()).replace("+", "%20")
    }
}
