package expo.modules.quoteimagesharing

import android.app.PendingIntent
import android.content.ClipData
import android.content.Context
import android.content.Intent
import android.content.pm.LabeledIntent
import android.graphics.drawable.Icon
import android.net.Uri
import android.os.Build
import androidx.annotation.RequiresApi
import androidx.core.content.FileProvider
import expo.modules.kotlin.Promise
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File

class QuoteImageSharingModule : Module() {
  private var pending: Promise? = null

  override fun definition() = ModuleDefinition {
    Name("QuoteImageSharing")

    AsyncFunction("shareAsync") { url: String, promise: Promise ->
      check(pending == null) { "Image sharing is already in progress" }

      val activity = appContext.throwingActivity
      val file = quoteCacheFile(activity, Uri.parse(url))
      val contentUri = FileProvider.getUriForFile(
        activity,
        "${activity.packageName}.SharingFileProvider",
        file
      )
      val send = Intent(Intent.ACTION_SEND).apply {
        type = "image/png"
        putExtra(Intent.EXTRA_STREAM, contentUri)
        clipData = ClipData.newUri(activity.contentResolver, file.name, contentUri)
        addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
      }
      val save = Intent(activity, SaveQuoteImageActivity::class.java).apply {
        data = contentUri
        addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
      }
      val chooser = Intent.createChooser(send, null)
      if (Build.VERSION.SDK_INT >= 34) {
        addSaveAction(activity, chooser, save)
      } else {
        chooser.putExtra(
          Intent.EXTRA_INITIAL_INTENTS,
          arrayOf(
            LabeledIntent(save, activity.packageName, R.string.quote_image_save, android.R.drawable.ic_menu_save)
          )
        )
      }

      pending = promise
      try {
        activity.startActivityForResult(chooser, SHARE_REQUEST_CODE)
      } catch (error: Exception) {
        pending = null
        throw error
      }
    }.runOnQueue(Queues.MAIN)

    OnActivityResult { _, (code) ->
      if (code == SHARE_REQUEST_CODE) {
        val finished = pending
        pending = null
        finished?.resolve(null)
      }
    }
  }

  @RequiresApi(34)
  private fun addSaveAction(context: Context, chooser: Intent, save: Intent) {
    val saveIntent = PendingIntent.getActivity(
      context,
      0,
      save,
      PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_ONE_SHOT
    )
    val action = android.service.chooser.ChooserAction.Builder(
      Icon.createWithResource("android", android.R.drawable.ic_menu_save),
      context.getString(R.string.quote_image_save),
      saveIntent
    ).build()
    chooser.putExtra(Intent.EXTRA_CHOOSER_CUSTOM_ACTIONS, arrayOf(action))
  }

  companion object {
    private const val SHARE_REQUEST_CODE = 8525
  }
}

internal fun quoteCacheFile(context: Context, uri: Uri): File {
  require(uri.scheme == "file")
  val file = File(requireNotNull(uri.path)).canonicalFile
  val cache = listOfNotNull(context.cacheDir, context.externalCacheDir)
  require(cache.any { it.canonicalFile == file.parentFile } && file.extension == "png" && file.isFile) {
    "Invalid quote PNG"
  }
  return file
}
