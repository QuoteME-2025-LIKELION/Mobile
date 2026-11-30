package expo.modules.quoteimagesharing

import android.Manifest
import android.app.Activity
import android.content.ContentValues
import android.content.pm.PackageManager
import android.media.MediaScannerConnection
import android.os.Build
import android.os.Bundle
import android.os.Environment
import android.provider.MediaStore
import android.widget.Toast
import androidx.annotation.RequiresApi
import java.io.File
import java.io.InputStream
import kotlin.concurrent.thread

class SaveQuoteImageActivity : Activity() {
  private var source: InputStream? = null

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    try {
      val uri = requireNotNull(intent.data)
      require(uri.scheme == "content" && uri.authority == "${packageName}.SharingFileProvider")
      source = requireNotNull(contentResolver.openInputStream(uri))
    } catch (_: Exception) {
      finishWithMessage(R.string.quote_image_save_failed)
      return
    }

    if (Build.VERSION.SDK_INT < 29 &&
      checkSelfPermission(Manifest.permission.WRITE_EXTERNAL_STORAGE) != PackageManager.PERMISSION_GRANTED
    ) {
      requestPermissions(arrayOf(Manifest.permission.WRITE_EXTERNAL_STORAGE), STORAGE_REQUEST_CODE)
    } else {
      save()
    }
  }

  override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<out String>, grantResults: IntArray) {
    super.onRequestPermissionsResult(requestCode, permissions, grantResults)
    if (requestCode != STORAGE_REQUEST_CODE) return
    if (grantResults.firstOrNull() == PackageManager.PERMISSION_GRANTED) {
      save()
    } else {
      finishWithMessage(R.string.quote_image_save_permission)
    }
  }

  override fun onDestroy() {
    source?.close()
    super.onDestroy()
  }

  private fun save() {
    val input = source ?: return
    source = null
    thread {
      val result = try {
        input.use {
          if (Build.VERSION.SDK_INT >= 29) insertImage(it) else saveLegacyImage(it)
        }
        R.string.quote_image_saved
      } catch (_: Exception) {
        R.string.quote_image_save_failed
      }
      runOnUiThread { finishWithMessage(result) }
    }
  }

  @RequiresApi(29)
  private fun insertImage(input: InputStream) {
    val values = ContentValues().apply {
      put(MediaStore.Images.Media.DISPLAY_NAME, "QuoteMe-${System.currentTimeMillis()}.png")
      put(MediaStore.Images.Media.MIME_TYPE, "image/png")
      put(MediaStore.Images.Media.RELATIVE_PATH, "${Environment.DIRECTORY_PICTURES}/QuoteMe")
      put(MediaStore.Images.Media.IS_PENDING, 1)
    }
    val uri = requireNotNull(contentResolver.insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, values))
    try {
      requireNotNull(contentResolver.openOutputStream(uri)).use { input.copyTo(it) }
      check(contentResolver.update(uri, ContentValues().apply {
        put(MediaStore.Images.Media.IS_PENDING, 0)
      }, null, null) == 1)
    } catch (error: Exception) {
      contentResolver.delete(uri, null, null)
      throw error
    }
  }

  @Suppress("DEPRECATION")
  private fun saveLegacyImage(input: InputStream) {
    val directory = File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_PICTURES), "QuoteMe")
    check(directory.isDirectory || directory.mkdirs())
    val file = File.createTempFile("QuoteMe-", ".png", directory)
    try {
      file.outputStream().use { input.copyTo(it) }
      MediaScannerConnection.scanFile(applicationContext, arrayOf(file.path), arrayOf("image/png"), null)
    } catch (error: Exception) {
      file.delete()
      throw error
    }
  }

  private fun finishWithMessage(message: Int) {
    Toast.makeText(applicationContext, message, Toast.LENGTH_SHORT).show()
    finish()
  }

  companion object {
    private const val STORAGE_REQUEST_CODE = 1
  }
}
