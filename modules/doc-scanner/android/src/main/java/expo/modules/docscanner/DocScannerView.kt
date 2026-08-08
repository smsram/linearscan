package expo.modules.docscanner

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.*
import android.media.ExifInterface
import android.view.View
import android.view.ViewGroup
import android.widget.FrameLayout
import androidx.camera.core.*
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.camera.view.PreviewView
import androidx.core.content.ContextCompat
import androidx.lifecycle.LifecycleOwner
import expo.modules.kotlin.AppContext
import expo.modules.kotlin.viewevent.EventDispatcher
import expo.modules.kotlin.views.ExpoView
import org.tensorflow.lite.Interpreter
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.nio.channels.FileChannel
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors
import kotlin.math.abs
import kotlin.math.hypot
import kotlin.math.max

@SuppressLint("ViewConstructor")
class DocScannerView(context: Context, appContext: AppContext) : ExpoView(context, appContext) {
    
    private val onCornersDetected by EventDispatcher()
    private val onAutoCapture by EventDispatcher()
    
    private val previewView = PreviewView(context)
    private val overlayView = DocumentOverlayView(context)
    
    private var cameraExecutor: ExecutorService = Executors.newSingleThreadExecutor()
    private var tfliteInterpreter: Interpreter? = null
    private var imageCapture: ImageCapture? = null
    
    private val MODEL_SIZE = 256
    private val CONFIDENCE_THRESHOLD = 0.3f
    private var isAutoMode: Boolean = true
    
    private var lastNormalizedPoints = FloatArray(8)
    private var stableStartTime = 0L
    private val STABILITY_TOLERANCE = 0.04f 
    private val STABILITY_TIME_MS = 1000L   
    private var latestNormalizedPoints: FloatArray? = null 
    
    private val byteBuffer = ByteBuffer.allocateDirect(4 * MODEL_SIZE * MODEL_SIZE * 3).apply { order(ByteOrder.nativeOrder()) }
    private val intValues = IntArray(MODEL_SIZE * MODEL_SIZE)
    private val outCoords = Array(1) { FloatArray(8) }
    private val outScore = Array(1) { FloatArray(1) }
    private val outputMap = HashMap<Int, Any>()

    init {
        previewView.layoutParams = FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT)
        previewView.scaleType = PreviewView.ScaleType.FILL_CENTER
        overlayView.layoutParams = FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT)
        
        addView(previewView)
        addView(overlayView)
        setupTFLite()
    }

    override fun onLayout(changed: Boolean, left: Int, top: Int, right: Int, bottom: Int) {
        super.onLayout(changed, left, top, right, bottom)
        val w = right - left
        val h = bottom - top
        previewView.layout(0, 0, w, h)
        overlayView.layout(0, 0, w, h)
    }

    private val measureAndLayout = Runnable {
        measure(MeasureSpec.makeMeasureSpec(width, MeasureSpec.EXACTLY), MeasureSpec.makeMeasureSpec(height, MeasureSpec.EXACTLY))
        layout(left, top, right, bottom)
    }

    override fun requestLayout() {
        super.requestLayout()
        post(measureAndLayout)
    }

    override fun onAttachedToWindow() {
        super.onAttachedToWindow()
        startCamera()
    }

    private fun setupTFLite() {
        try {
            val options = Interpreter.Options().apply { setNumThreads(4) }
            val fileDescriptor = context.assets.openFd("model_float32.tflite")
            val inputStream = FileInputStream(fileDescriptor.fileDescriptor)
            val mappedByteBuffer = inputStream.channel.map(FileChannel.MapMode.READ_ONLY, fileDescriptor.startOffset, fileDescriptor.declaredLength)
            tfliteInterpreter = Interpreter(mappedByteBuffer, options)

            val isCoords0 = (tfliteInterpreter!!.getOutputTensor(0).shape().reduce { acc, i -> acc * i } == 8)
            outputMap[if (isCoords0) 0 else 1] = outCoords
            outputMap[if (isCoords0) 1 else 0] = outScore
        } catch (e: Exception) { e.printStackTrace() }
    }

    private fun startCamera() {
        val cameraProviderFuture = ProcessCameraProvider.getInstance(context)
        cameraProviderFuture.addListener({
            val cameraProvider = cameraProviderFuture.get()
            val preview = Preview.Builder().build().also { it.setSurfaceProvider(previewView.surfaceProvider) }
            imageCapture = ImageCapture.Builder().setCaptureMode(ImageCapture.CAPTURE_MODE_MINIMIZE_LATENCY).build()
            val imageAnalyzer = ImageAnalysis.Builder()
                .setBackpressureStrategy(ImageAnalysis.STRATEGY_KEEP_ONLY_LATEST)
                .setOutputImageFormat(ImageAnalysis.OUTPUT_IMAGE_FORMAT_RGBA_8888)
                .build().also { it.setAnalyzer(cameraExecutor) { proxy -> processImageFrame(proxy) } }

            try {
                cameraProvider.unbindAll()
                val currentActivity = appContext.currentActivity as? LifecycleOwner
                if (currentActivity != null) {
                    cameraProvider.bindToLifecycle(currentActivity, CameraSelector.DEFAULT_BACK_CAMERA, preview, imageCapture, imageAnalyzer)
                }
            } catch (exc: Exception) { exc.printStackTrace() }
        }, ContextCompat.getMainExecutor(context))
    }

    fun setFlashMode(mode: String) {
        imageCapture?.flashMode = when (mode) {
            "on" -> ImageCapture.FLASH_MODE_ON
            "auto" -> ImageCapture.FLASH_MODE_AUTO
            else -> ImageCapture.FLASH_MODE_OFF
        }
    }

    // ✅ FIXED: Instantly wipes memory of old corners when toggling to Manual Mode
    fun setAutoMode(auto: Boolean) {
        isAutoMode = auto
        if (!auto) {
            overlayView.updatePoints(null)
            latestNormalizedPoints = null
            stableStartTime = 0L
        }
    }

    fun takePhoto(promise: expo.modules.kotlin.Promise) {
        val capture = imageCapture ?: return promise.reject("ERR", "Camera not ready", null)
        val tempPhotoFile = File(context.cacheDir, "temp_${System.currentTimeMillis()}.jpg")
        val outputOptions = ImageCapture.OutputFileOptions.Builder(tempPhotoFile).build()

        capture.takePicture(outputOptions, ContextCompat.getMainExecutor(context), object : ImageCapture.OnImageSavedCallback {
            override fun onImageSaved(output: ImageCapture.OutputFileResults) {
                try {
                    // 1. ALWAYS fix the EXIF Hardware Rotation first so the RAW image is perfectly upright
                    val exif = ExifInterface(tempPhotoFile.absolutePath)
                    val rotation = exif.getAttributeInt(ExifInterface.TAG_ORIENTATION, ExifInterface.ORIENTATION_NORMAL)
                    val matrix = Matrix()
                    when (rotation) {
                        ExifInterface.ORIENTATION_ROTATE_90 -> matrix.postRotate(90f)
                        ExifInterface.ORIENTATION_ROTATE_180 -> matrix.postRotate(180f)
                        ExifInterface.ORIENTATION_ROTATE_270 -> matrix.postRotate(270f)
                    }

                    val rawBitmap = BitmapFactory.decodeFile(tempPhotoFile.absolutePath)
                    val uprightBitmap = Bitmap.createBitmap(rawBitmap, 0, 0, rawBitmap.width, rawBitmap.height, matrix, true)
                    
                    // Save the perfectly upright RAW image
                    val rawFile = File(context.cacheDir, "raw_${System.currentTimeMillis()}.jpg")
                    val rawOut = FileOutputStream(rawFile)
                    uprightBitmap.compress(Bitmap.CompressFormat.JPEG, 95, rawOut)
                    rawOut.flush()
                    rawOut.close()

                    val rawUri = "file://${rawFile.absolutePath}"
                    var croppedUri = rawUri // Safe fallback for Manual Mode
                    val pts = latestNormalizedPoints?.clone()

                    // 2. HOMOGRAPHY ENGINE (WITH ANTI-CLIPPING PADDING)
                    if (isAutoMode && pts != null && pts.size == 8) {
                        val w = uprightBitmap.width.toFloat()
                        val h = uprightBitmap.height.toFloat()

                        val srcCoords = floatArrayOf(
                            pts[0] * w, pts[1] * h,
                            pts[2] * w, pts[3] * h,
                            pts[4] * w, pts[5] * h,
                            pts[6] * w, pts[7] * h
                        )

                        // ✅ THE FIX: Calculate the center, and push the corners OUTWARD by 3%
                        // This guarantees no text on the edge is ever clipped!
                        val cx = (srcCoords[0] + srcCoords[2] + srcCoords[4] + srcCoords[6]) / 4f
                        val cy = (srcCoords[1] + srcCoords[3] + srcCoords[5] + srcCoords[7]) / 4f
                        val paddingScale = 1.03f // 3% Expansion
                        
                        for (i in 0 until 8 step 2) {
                            srcCoords[i] = cx + (srcCoords[i] - cx) * paddingScale
                            srcCoords[i+1] = cy + (srcCoords[i+1] - cy) * paddingScale
                        }

                        val widthTop = hypot((srcCoords[2] - srcCoords[0]).toDouble(), (srcCoords[3] - srcCoords[1]).toDouble())
                        val widthBottom = hypot((srcCoords[4] - srcCoords[6]).toDouble(), (srcCoords[5] - srcCoords[7]).toDouble())
                        val newWidth = max(widthTop, widthBottom).toInt()

                        val heightLeft = hypot((srcCoords[6] - srcCoords[0]).toDouble(), (srcCoords[7] - srcCoords[1]).toDouble())
                        val heightRight = hypot((srcCoords[4] - srcCoords[2]).toDouble(), (srcCoords[5] - srcCoords[3]).toDouble())
                        val newHeight = max(heightLeft, heightRight).toInt()

                        val destCoords = floatArrayOf(
                            0f, 0f, 
                            newWidth.toFloat(), 0f, 
                            newWidth.toFloat(), newHeight.toFloat(), 
                            0f, newHeight.toFloat()
                        )

                        val perspectiveMatrix = Matrix()
                        perspectiveMatrix.setPolyToPoly(srcCoords, 0, destCoords, 0, 4)

                        val warpedBitmap = Bitmap.createBitmap(newWidth, newHeight, Bitmap.Config.ARGB_8888)
                        val canvas = Canvas(warpedBitmap)
                        canvas.drawBitmap(uprightBitmap, perspectiveMatrix, Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG))

                        val cropFile = File(context.cacheDir, "crop_${System.currentTimeMillis()}.jpg")
                        val cropOut = FileOutputStream(cropFile)
                        warpedBitmap.compress(Bitmap.CompressFormat.JPEG, 96, cropOut)
                        cropOut.flush()
                        cropOut.close()

                        croppedUri = "file://${cropFile.absolutePath}"
                        warpedBitmap.recycle()
                    }

                    // Memory cleanup
                    if (rawBitmap != uprightBitmap) rawBitmap.recycle()
                    uprightBitmap.recycle()
                    tempPhotoFile.delete()

                    promise.resolve(mapOf(
                        "rawUri" to rawUri,
                        "croppedUri" to croppedUri,
                        // ✅ Safely returns empty corners if capturing in manual mode
                        "corners" to (if (isAutoMode) pts?.toList() ?: emptyList<Float>() else emptyList<Float>())
                    ))

                } catch (e: Exception) {
                    e.printStackTrace()
                    promise.reject("ERR", e.message, e)
                }
            }

            override fun onError(exc: ImageCaptureException) {
                promise.reject("ERR", exc.message, exc)
            }
        })
    }

    private fun processImageFrame(imageProxy: ImageProxy) {
        try {
            if (!isAutoMode) return

            val interpreter = tfliteInterpreter ?: return
            val bitmap = imageProxy.toBitmap()
            val matrix = Matrix().apply { postRotate(imageProxy.imageInfo.rotationDegrees.toFloat()) }
            val rotatedBitmap = Bitmap.createBitmap(bitmap, 0, 0, bitmap.width, bitmap.height, matrix, true)
            val resizedBitmap = Bitmap.createScaledBitmap(rotatedBitmap, MODEL_SIZE, MODEL_SIZE, true)

            byteBuffer.rewind()
            resizedBitmap.getPixels(intValues, 0, MODEL_SIZE, 0, 0, MODEL_SIZE, MODEL_SIZE)

            for (pixelValue in intValues) {
                val r = ((pixelValue shr 16) and 0xFF) / 255.0f
                val g = ((pixelValue shr 8) and 0xFF) / 255.0f
                val b = (pixelValue and 0xFF) / 255.0f
                byteBuffer.putFloat((r - 0.485f) / 0.229f)
                byteBuffer.putFloat((g - 0.456f) / 0.224f)
                byteBuffer.putFloat((b - 0.406f) / 0.225f)
            }
            byteBuffer.rewind()

            interpreter.runForMultipleInputsOutputs(arrayOf(byteBuffer), outputMap)

            val coords = outCoords[0]
            val score = outScore[0][0]

            val viewW = previewView.width.toFloat()
            val viewH = previewView.height.toFloat()

            if (isAutoMode && score > CONFIDENCE_THRESHOLD && viewW > 0 && viewH > 0) {
                latestNormalizedPoints = coords.clone()

                val imageW = rotatedBitmap.width.toFloat()
                val imageH = rotatedBitmap.height.toFloat()
                val scale = max(viewW / imageW, viewH / imageH)
                val offsetX = (imageW * scale - viewW) / 2f
                val offsetY = (imageH * scale - viewH) / 2f

                val mapX = { normX: Float -> (normX * imageW * scale) - offsetX }
                val mapY = { normY: Float -> (normY * imageH * scale) - offsetY }

                val mappedPoints = floatArrayOf(
                    mapX(coords[0]), mapY(coords[1]), mapX(coords[2]), mapY(coords[3]),
                    mapX(coords[4]), mapY(coords[5]), mapX(coords[6]), mapY(coords[7])
                )
                
                overlayView.updatePoints(mappedPoints)
                onCornersDetected(mapOf("points" to mappedPoints.toList()))

                var isStable = true
                for (i in 0 until 8) {
                    if (abs(coords[i] - lastNormalizedPoints[i]) > STABILITY_TOLERANCE) {
                        isStable = false
                        break
                    }
                }

                if (isStable) {
                    if (stableStartTime == 0L) {
                        stableStartTime = System.currentTimeMillis()
                    } else if (System.currentTimeMillis() - stableStartTime > STABILITY_TIME_MS) {
                        onAutoCapture(emptyMap())
                        stableStartTime = System.currentTimeMillis() + 2000L 
                    }
                } else {
                    stableStartTime = 0L
                    System.arraycopy(coords, 0, lastNormalizedPoints, 0, 8)
                }

            } else {
                overlayView.updatePoints(null)
                stableStartTime = 0L
            }
        } catch (e: Exception) {
            e.printStackTrace()
        } finally {
            imageProxy.close()
        }
    }
}

class DocumentOverlayView(context: Context) : View(context) {
    init { setWillNotDraw(false) }

    private val currentPoints = FloatArray(8)
    private val targetPoints = FloatArray(8)
    private var isTracking = false

    private val themeColor = Color.parseColor("#208AEF")
    
    private val fillPaint = Paint().apply {
        color = Color.parseColor("#35208AEF") 
        style = Paint.Style.FILL
        isAntiAlias = true
    }
    
    private val borderPaint = Paint().apply {
        color = themeColor
        style = Paint.Style.STROKE
        strokeWidth = 4f 
        strokeJoin = Paint.Join.ROUND
        strokeCap = Paint.Cap.ROUND
        isAntiAlias = true
    }

    private val cornerCorePaint = Paint().apply {
        color = Color.WHITE
        style = Paint.Style.FILL
        isAntiAlias = true
    }
    private val cornerStrokePaint = Paint().apply {
        color = themeColor
        style = Paint.Style.STROKE
        strokeWidth = 3f 
        isAntiAlias = true
    }

    fun updatePoints(newPoints: FloatArray?) {
        if (newPoints == null) {
            isTracking = false
            postInvalidate()
            return
        }

        System.arraycopy(newPoints, 0, targetPoints, 0, 8)

        if (!isTracking) {
            System.arraycopy(newPoints, 0, currentPoints, 0, 8)
            isTracking = true
        }
        
        postInvalidate()
    }

    override fun onDraw(canvas: Canvas) {
        super.onDraw(canvas)
        if (!isTracking) return

        var needsAnotherFrame = false
        val smoothingFactor = 0.35f 

        for (i in 0 until 8) {
            val diff = targetPoints[i] - currentPoints[i]
            if (abs(diff) > 0.5f) { 
                currentPoints[i] += diff * smoothingFactor
                needsAnotherFrame = true
            } else {
                currentPoints[i] = targetPoints[i] 
            }
        }

        val p = currentPoints
        val path = Path()
        path.moveTo(p[0], p[1])
        path.lineTo(p[2], p[3])
        path.lineTo(p[4], p[5])
        path.lineTo(p[6], p[7])
        path.close()

        canvas.drawPath(path, fillPaint)
        canvas.drawPath(path, borderPaint)

        val cornerRadius = 10f 
        for (i in 0 until 8 step 2) {
            canvas.drawCircle(p[i], p[i+1], cornerRadius, cornerCorePaint)
            canvas.drawCircle(p[i], p[i+1], cornerRadius, cornerStrokePaint)
        }

        if (needsAnotherFrame) {
            postInvalidateOnAnimation() 
        }
    }
}