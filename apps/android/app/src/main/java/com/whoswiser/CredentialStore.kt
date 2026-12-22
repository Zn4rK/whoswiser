package com.whoswiser

import android.content.SharedPreferences
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.SerializationException
import kotlinx.serialization.encodeToString
import java.security.GeneralSecurityException
import java.security.KeyStore
import java.security.ProviderException
import java.util.Base64
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

private const val KEY_ALIAS = BuildConfig.APPLICATION_ID + ".sessions.v1"

/** One encrypted record per server. The server address is authenticated alongside the ciphertext. */
internal class CredentialStore(private val settings: SharedPreferences) {
    private fun key(): SecretKey {
        val store = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
        return store.getKey(KEY_ALIAS, null) as? SecretKey ?: KeyGenerator.getInstance(
            KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore"
        ).apply {
            init(KeyGenParameterSpec.Builder(KEY_ALIAS, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setKeySize(256)
                .build())
        }.generateKey()
    }

    private fun encrypt(origin: String, credentials: Credentials): String {
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.ENCRYPT_MODE, key())
        cipher.updateAAD(origin.toByteArray())
        val encrypted = cipher.doFinal(wire.encodeToString(credentials).toByteArray())
        return Base64.getEncoder().encodeToString(cipher.iv + encrypted)
    }

    private fun decrypt(origin: String, encrypted: String): Credentials {
        val bytes = Base64.getDecoder().decode(encrypted)
        require(bytes.size >= 28)
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.DECRYPT_MODE, key(), GCMParameterSpec(128, bytes, 0, 12))
        cipher.updateAAD(origin.toByteArray())
        return wire.decodeFromString(cipher.doFinal(bytes, 12, bytes.size - 12).decodeToString())
    }

    private inline fun <T> secure(block: () -> T): T = try {
        block()
    } catch (e: Exception) {
        when (e) {
            is GeneralSecurityException, is SerializationException, is IllegalArgumentException,
            is ProviderException -> throw ApiError("credential_store")
            else -> throw e
        }
    }

    suspend fun load(origin: String): Credentials = withContext(Dispatchers.IO) {
        val saved = settings.getString("credentials@$origin", null)
        if (saved != null) return@withContext secure {
            decrypt(origin, saved).also { require(it.persistable) }
        }
        val legacy = settings.getString("token@$origin", null) ?: return@withContext Credentials()
        // Migrate the old guest token and remove its plaintext copy in the same commit.
        val record = Credentials(token = legacy)
        save(origin, record)
        record
    }

    suspend fun save(origin: String, value: Credentials, clearRoom: Boolean = false, restoredRoom: String? = null) = withContext(Dispatchers.IO) {
        if (!value.persistable || origin == ReviewAccount.ORIGIN) throw ApiError("credential_store")
        val editor = settings.edit().remove("token@$origin")
        val item = "credentials@$origin"
        if (clearRoom) editor.putString("room@$origin", restoredRoom)
        if (value == Credentials()) editor.remove(item)
        else editor.putString(item, secure { encrypt(origin, value) })
        if (!editor.commit()) throw ApiError("credential_store")
    }
}
