package expo.modules.quotepkce

import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.security.MessageDigest
import java.security.SecureRandom
import kotlin.io.encoding.Base64

class QuotePkceModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("QuotePkce")
    AsyncFunction("createAsync") { createPkce() }
  }
}

internal fun createPkce(): Map<String, String> {
  val base64 = Base64.UrlSafe.withPadding(Base64.PaddingOption.ABSENT)
  val verifier = base64.encode(ByteArray(32).also(SecureRandom()::nextBytes))
  val digest = MessageDigest.getInstance("SHA-256").digest(verifier.toByteArray(Charsets.US_ASCII))
  return mapOf("verifier" to verifier, "challenge" to base64.encode(digest))
}
