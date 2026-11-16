package com.ownfm.app.net

import com.ownfm.app.data.Station
import com.ownfm.app.data.Track
import com.squareup.moshi.Moshi
import com.squareup.moshi.kotlin.reflect.KotlinJsonAdapterFactory
import retrofit2.Retrofit
import retrofit2.converter.moshi.MoshiConverterFactory
import retrofit2.http.Body
import retrofit2.http.GET
import retrofit2.http.POST
import retrofit2.http.Path
import retrofit2.http.Query

data class LoginBody(val username: String, val password: String)
data class LoginResp(val token: String, val openMode: Boolean? = null)

data class PersonalResp(val station: Station? = null, val listener: String? = null, val tracks: List<Track> = emptyList())
data class StreamResp(val url: String? = null, val liveUrl: String? = null, val mount: String? = null, val slug: String? = null)

interface OwnFmApi {
    @POST("api/auth/login")
    suspend fun login(@Body body: LoginBody): LoginResp

    @GET("api/stations")
    suspend fun stations(): List<Station>

    @GET("api/stations/{id}/personal")
    suspend fun personal(@Path("id") id: String, @Query("n") n: Int = 5): PersonalResp

    @GET("api/stations/{id}/stream")
    suspend fun stream(@Path("id") id: String): StreamResp

    @GET("healthz")
    suspend fun health(): Map<String, Any>
}

object ApiFactory {
    private val moshi = Moshi.Builder().add(KotlinJsonAdapterFactory()).build()
    fun create(baseUrl: String, tokenProvider: () -> String?): OwnFmApi {
        val client = okhttp3.OkHttpClient.Builder()
            .addInterceptor { chain ->
                val req = chain.request().newBuilder()
                tokenProvider()?.let { req.addHeader("Authorization", "Bearer $it") }
                chain.proceed(req.build())
            }
            .build()
        return Retrofit.Builder()
            .baseUrl(if (baseUrl.endsWith("/")) baseUrl else "$baseUrl/")
            .client(client)
            .addConverterFactory(MoshiConverterFactory.create(moshi))
            .build()
            .create(OwnFmApi::class.java)
    }
}