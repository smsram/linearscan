package expo.modules.docscanner

import android.graphics.*
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File
import java.io.FileOutputStream
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

class DocScannerModule : Module() {
    override fun definition() = ModuleDefinition {
        Name("DocScanner")

        View(DocScannerView::class) {
            Events("onCornersDetected", "onAutoCapture")

            Prop("flashMode") { view: DocScannerView, mode: String -> view.setFlashMode(mode) }
            Prop("isAutoMode") { view: DocScannerView, isAuto: Boolean -> view.setAutoMode(isAuto) }

            AsyncFunction("takePhotoAsync") { view: DocScannerView, promise: expo.modules.kotlin.Promise ->
                view.takePhoto(promise)
            }
        }

        // ✅ DOCUMENT FILTER PIPELINE (shadow-aware, scanner-grade)
        AsyncFunction("applyFilterAsync") { uriString: String, filterType: String ->
            if (filterType == "Original") return@AsyncFunction uriString

            val path = uriString.replace("file://", "")
            var srcBitmap: Bitmap? = BitmapFactory.decodeFile(path)
                ?: throw Exception("Cannot load image")
            var outBitmap: Bitmap? = null

            try {
                outBitmap = DocumentFilterEngine.apply(srcBitmap!!, filterType)

                val outFile = File(appContext.reactContext?.cacheDir, "theme_${System.currentTimeMillis()}.jpg")
                FileOutputStream(outFile).use { stream ->
                    outBitmap.compress(Bitmap.CompressFormat.JPEG, 92, stream)
                    stream.flush()
                }

                "file://${outFile.absolutePath}"
            } finally {
                // Always release native bitmap memory, even if an exception is thrown above.
                srcBitmap?.takeIf { !it.isRecycled }?.recycle()
                outBitmap?.takeIf { it !== srcBitmap && !it.isRecycled }?.recycle()
                srcBitmap = null
            }
        }
    }
}

/**
 * Scanner-grade document filter engine.
 *
 * Shared building block: an "illumination map" — a heavily blurred, downsampled copy of the
 * image that represents *only* the lighting/shadow gradient, not the document content (text,
 * lines, ink). Dividing the real pixel by this map cancels out uneven lighting and shadows
 * regardless of the input image's resolution, because the blur radius is computed relative to
 * the image size rather than a fixed pixel count.
 */
object DocumentFilterEngine {

    fun apply(src: Bitmap, filterType: String): Bitmap {
        // Some filters need an ARGB_8888 working copy (src may be RGB_565/hardware config).
        // We keep a flag so we know whether 'rgba' is a NEW allocation we own and must
        // recycle, or just an alias of 'src' that the caller still owns.
        val needsCopy = src.config != Bitmap.Config.ARGB_8888
        val rgba = if (needsCopy) src.copy(Bitmap.Config.ARGB_8888, false) else src

        val result = when (filterType) {
            "Grayscale" -> grayscale(rgba)
            "Light Text" -> lightText(rgba)
            "B&W" -> blackAndWhite(rgba)
            "Magic Color" -> magicColor(rgba)
            "Whiteboard" -> whiteboard(rgba)
            else -> rgba
        }

        // Every filter branch above allocates and returns a NEW bitmap distinct from 'rgba'
        // (none of them return their input). If we made an owned copy, free it now.
        if (needsCopy && result !== rgba) {
            rgba.recycle()
        }

        return result
    }

    // ---------------------------------------------------------------------
    // Filter 3: Grayscale — pure luminance, no shadow removal, no contrast change
    // ---------------------------------------------------------------------
    private fun grayscale(src: Bitmap): Bitmap {
        val out = Bitmap.createBitmap(src.width, src.height, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(out)
        val paint = Paint(Paint.ANTI_ALIAS_FLAG)
        paint.colorFilter = ColorMatrixColorFilter(ColorMatrix().apply { setSaturation(0f) })
        canvas.drawBitmap(src, 0f, 0f, paint)
        return out
    }

    // ---------------------------------------------------------------------
    // Filter 5: Light Text — darken faint marks using a LOCAL contrast curve
    // anchored to the detected paper brightness, not a fixed global offset.
    // ---------------------------------------------------------------------
    private fun lightText(src: Bitmap): Bitmap {
        val w = src.width
        val h = src.height
        val pixels = IntArray(w * h)
        src.getPixels(pixels, 0, w, 0, 0, w, h)

        // Estimate the paper white point from the histogram (98th percentile of luminance),
        // so the curve adapts to off-white / cream paper instead of assuming pure white 255.
        val histogram = IntArray(256)
        for (p in pixels) {
            val lum = luminance(Color.red(p), Color.green(p), Color.blue(p))
            histogram[lum]++
        }
        val total = w.toLong() * h.toLong()
        var cum = 0L
        var paperWhite = 255
        val targetCount = (total * 0.98).toLong()
        for (i in 255 downTo 0) {
            cum += histogram[i]
            if (cum >= total - targetCount) { paperWhite = i; break }
        }
        paperWhite = paperWhite.coerceIn(180, 255)

        // Build a curve that: keeps near-paperWhite pixels at white, but aggressively
        // darkens everything below ~70% of paperWhite (faint pencil / faded ink sits here).
        val curve = IntArray(256)
        val blackPoint = (paperWhite * 0.55f)
        for (i in 0..255) {
            val v = if (i >= paperWhite) {
                255f
            } else if (i <= blackPoint) {
                0f
            } else {
                // Steep S-curve between blackPoint and paperWhite
                val t = (i - blackPoint) / (paperWhite - blackPoint)
                val eased = t * t * (3f - 2f * t) // smoothstep -> punchy but not harsh clipping
                eased * 255f
            }
            curve[i] = v.roundToInt().coerceIn(0, 255)
        }

        for (i in pixels.indices) {
            val p = pixels[i]
            val r = curve[Color.red(p)]
            val g = curve[Color.green(p)]
            val b = curve[Color.blue(p)]
            pixels[i] = Color.rgb(r, g, b)
        }

        val out = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
        out.setPixels(pixels, 0, w, 0, 0, w, h)
        return out
    }

    // ---------------------------------------------------------------------
    // Filter 2: Black & White — shadow removal + true local adaptive threshold
    // (Sauvola-style: threshold depends on local mean & contrast, not one fixed cutoff)
    // ---------------------------------------------------------------------
    private fun blackAndWhite(src: Bitmap): Bitmap {
        val w = src.width
        val h = src.height
        val pixels = IntArray(w * h)
        src.getPixels(pixels, 0, w, 0, 0, w, h)

        val lum = IntArray(w * h)
        for (i in pixels.indices) {
            val p = pixels[i]
            lum[i] = luminance(Color.red(p), Color.green(p), Color.blue(p))
        }

        // Local mean & local std-dev via box blur passes (cheap separable box blur,
        // applied at full resolution but with an integral-image-free running sum for speed).
        val windowRadius = max(8, (min(w, h) / 60)) // local window scales with image size (~"15x15" at typical scan res)
        val localMean = boxBlurGray(lum, w, h, windowRadius)
        val localMeanSq = boxBlurGray(IntArray(lum.size) { lum[it] * lum[it] }, w, h, windowRadius)

        val out = IntArray(w * h)
        val k = 0.18f   // Sauvola sensitivity constant
        val rRange = 128f // dynamic range of std-dev
        for (i in pixels.indices) {
            val mean = localMean[i].toFloat()
            val meanSq = localMeanSq[i].toFloat()
            val variance = max(0f, meanSq - mean * mean)
            val stdDev = kotlin.math.sqrt(variance)

            // Sauvola threshold: lower in flat/bright regions, adapts upward where local
            // contrast is high (i.e. near real ink), so faint strokes in evenly-lit areas
            // still register as foreground while shadow gradients (locally flat, just dim)
            // get treated as background and pushed to white.
            val threshold = mean * (1f + k * ((stdDev / rRange) - 1f))

            out[i] = if (lum[i] < threshold) Color.BLACK else Color.WHITE
        }

        val outBitmap = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
        outBitmap.setPixels(out, 0, w, 0, 0, w, h)
        return outBitmap
    }

    // ---------------------------------------------------------------------
    // Filter 1: Magic Color — shadow removal (background division) + gentle
    // contrast lift + moderate saturation boost. Mimics a flatbed scanner.
    // ---------------------------------------------------------------------
    private fun magicColor(src: Bitmap): Bitmap {
        val corrected = removeShadowsByDivision(
            src,
            whiteClipDiff = 30,     // how close to background counts as "paper" -> snap to white
            contrastBoost = 1.12f,  // mild punch so ink reads crisp
            preserveColor = true
        )

        // Draw the saturation boost into a FRESH bitmap — drawing a bitmap onto a canvas
        // backed by that same bitmap is undefined behavior on some GPU/driver combos.
        val finalOut = Bitmap.createBitmap(corrected.width, corrected.height, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(finalOut)
        val paint = Paint(Paint.ANTI_ALIAS_FLAG)
        // 30-40% saturation boost on top of the shadow-corrected image, per spec.
        paint.colorFilter = ColorMatrixColorFilter(ColorMatrix().apply { setSaturation(1.35f) })
        canvas.drawBitmap(corrected, 0f, 0f, paint)
        corrected.recycle()
        return finalOut
    }

    // ---------------------------------------------------------------------
    // Filter 4: Whiteboard — aggressive background clipping (kills glare/board
    // tint) while protecting saturated marker ink via a color-distance mask.
    // ---------------------------------------------------------------------
    private fun whiteboard(src: Bitmap): Bitmap {
        val corrected = removeShadowsByDivision(
            src,
            whiteClipDiff = 16,     // aggressive: most of the board should snap to white
            contrastBoost = 1.05f,
            preserveColor = true,
            inkProtect = true        // boosts saturation of remaining colored pixels (marker ink) extra hard
        )
        return corrected
    }

    // ---------------------------------------------------------------------
    // Shared shadow-removal core (NoteShrink-style background division),
    // fixed to: (a) scale blur radius to image size, not a hardcoded divisor,
    // (b) use a real box-blurred illumination map per channel,
    // (c) clamp safely so near-black background samples don't blow out pixels,
    // (d) only apply correction strength proportional to detected unevenness,
    //     so well-lit, flat images aren't artificially altered.
    // ---------------------------------------------------------------------
    private fun removeShadowsByDivision(
        src: Bitmap,
        whiteClipDiff: Int,
        contrastBoost: Float,
        preserveColor: Boolean,
        inkProtect: Boolean = false
    ): Bitmap {
        val w = src.width
        val h = src.height
        val pixels = IntArray(w * h)
        src.getPixels(pixels, 0, w, 0, 0, w, h)

        // Build illumination map at a fixed *absolute* working resolution (independent of
        // input size) so the shadow estimate always represents lighting, never fine detail.
        val targetLong = 200 // long edge of the downsampled map, in px
        val scale = targetLong.toFloat() / max(w, h)
        val mapW = max(1, (w * scale).roundToInt())
        val mapH = max(1, (h * scale).roundToInt())

        val smallMap = Bitmap.createScaledBitmap(src, mapW, mapH, true)
        // Two-pass box blur on the small map approximates a wide Gaussian cheaply and removes
        // the tiling artifacts a single nearest/bilinear downscale would leave behind.
        val blurredSmall = boxBlurBitmap(smallMap, max(1, mapW / 12))
        smallMap.recycle()
        val illumination = Bitmap.createScaledBitmap(blurredSmall, w, h, true)
        blurredSmall.recycle()

        val bgPixels = IntArray(w * h)
        illumination.getPixels(bgPixels, 0, w, 0, 0, w, h)
        illumination.recycle()

        // Measure how uneven the lighting actually is, to scale correction strength.
        // (Big-company scanner apps don't "fix" already-flat lighting — they leave it alone.)
        var bgMin = 255
        var bgMax = 0
        for (bp in bgPixels) {
            val l = luminance(Color.red(bp), Color.green(bp), Color.blue(bp))
            if (l < bgMin) bgMin = l
            if (l > bgMax) bgMax = l
        }
        val unevenness = (bgMax - bgMin).coerceIn(0, 255)
        // 0 = perfectly flat lighting -> correctionStrength 0 (no-op blend)
        // 60+ = strong shadow -> correctionStrength 1 (full division correction)
        val correctionStrength = (unevenness / 60f).coerceIn(0f, 1f)

        val out = IntArray(w * h)
        for (i in pixels.indices) {
            val p = pixels[i]
            val bg = bgPixels[i]

            val pr = Color.red(p); val pg = Color.green(p); val pb = Color.blue(p)
            val bgr = max(Color.red(bg), 8)
            val bgg = max(Color.green(bg), 8)
            val bgb = max(Color.blue(bg), 8)

            // Background-divided (shadow-corrected) candidate color.
            val corrR = (pr.toFloat() / bgr * 255f).coerceIn(0f, 255f)
            val corrG = (pg.toFloat() / bgg * 255f).coerceIn(0f, 255f)
            val corrB = (pb.toFloat() / bgb * 255f).coerceIn(0f, 255f)

            // Blend between original and corrected based on measured unevenness, so flat,
            // well-lit photos aren't artificially altered, and only real shadows get fixed.
            var r = pr + (corrR - pr) * correctionStrength
            var g = pg + (corrG - pg) * correctionStrength
            var b = pb + (corrB - pb) * correctionStrength

            // Distance from this pixel's *own* background sample, used to decide "is this
            // paper/board, or is it ink/content". Using local background (not global) keeps
            // this correct across the whole page even if lighting varies across it.
            val diff = (bgr - pr) + (bgg - pg) + (bgb - pb)

            if (diff < whiteClipDiff) {
                r = 255f; g = 255f; b = 255f
            } else if (inkProtect) {
                // Saturated marker ink (e.g. red/blue/green) should pop even harder on a
                // whiteboard, where everything else gets clipped to white above.
                val maxC = max(r, max(g, b))
                val minC = min(r, min(g, b))
                val sat = if (maxC > 0) (maxC - minC) / maxC else 0f
                if (sat > 0.18f) {
                    val boost = 1.25f
                    val mid = (r + g + b) / 3f
                    r = (mid + (r - mid) * boost).coerceIn(0f, 255f)
                    g = (mid + (g - mid) * boost).coerceIn(0f, 255f)
                    b = (mid + (b - mid) * boost).coerceIn(0f, 255f)
                }
            }

            if (!preserveColor) {
                val l = luminance(r.roundToInt().coerceIn(0,255), g.roundToInt().coerceIn(0,255), b.roundToInt().coerceIn(0,255)).toFloat()
                r = l; g = l; b = l
            }

            // Mild midtone contrast lift so ink reads crisp without blowing out highlights.
            r = applyContrast(r, contrastBoost)
            g = applyContrast(g, contrastBoost)
            b = applyContrast(b, contrastBoost)

            out[i] = Color.rgb(
                r.roundToInt().coerceIn(0, 255),
                g.roundToInt().coerceIn(0, 255),
                b.roundToInt().coerceIn(0, 255)
            )
        }

        val outBitmap = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
        outBitmap.setPixels(out, 0, w, 0, 0, w, h)
        return outBitmap
    }

    private fun applyContrast(value: Float, factor: Float): Float {
        val midpoint = 128f
        return ((value - midpoint) * factor + midpoint).coerceIn(0f, 255f)
    }

    private fun luminance(r: Int, g: Int, b: Int): Int =
        (0.299f * r + 0.587f * g + 0.114f * b).roundToInt().coerceIn(0, 255)

    /** Two-pass (horizontal+vertical) box blur on a full ARGB bitmap — fast Gaussian approximation. */
    private fun boxBlurBitmap(bmp: Bitmap, radius: Int): Bitmap {
        if (radius <= 0) return bmp.copy(bmp.config ?: Bitmap.Config.ARGB_8888, true)
        val w = bmp.width
        val h = bmp.height
        val pixels = IntArray(w * h)
        bmp.getPixels(pixels, 0, w, 0, 0, w, h)

        val horiz = IntArray(w * h)
        boxBlurPass(pixels, horiz, w, h, radius, horizontal = true)
        val vert = IntArray(w * h)
        boxBlurPass(horiz, vert, w, h, radius, horizontal = false)

        val out = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
        out.setPixels(vert, 0, w, 0, 0, w, h)
        return out
    }

    private fun boxBlurPass(src: IntArray, dst: IntArray, w: Int, h: Int, radius: Int, horizontal: Boolean) {
        if (horizontal) {
            for (y in 0 until h) {
                val rowOffset = y * w
                var sumR = 0; var sumG = 0; var sumB = 0; var count = 0
                for (x in -radius..radius) {
                    val xx = x.coerceIn(0, w - 1)
                    val p = src[rowOffset + xx]
                    sumR += Color.red(p); sumG += Color.green(p); sumB += Color.blue(p); count++
                }
                for (x in 0 until w) {
                    dst[rowOffset + x] = Color.rgb(sumR / count, sumG / count, sumB / count)
                    val addX = (x + radius + 1).coerceIn(0, w - 1)
                    val subX = (x - radius).coerceIn(0, w - 1)
                    val addP = src[rowOffset + addX]
                    val subP = src[rowOffset + subX]
                    sumR += Color.red(addP) - Color.red(subP)
                    sumG += Color.green(addP) - Color.green(subP)
                    sumB += Color.blue(addP) - Color.blue(subP)
                }
            }
        } else {
            for (x in 0 until w) {
                var sumR = 0; var sumG = 0; var sumB = 0; var count = 0
                for (y in -radius..radius) {
                    val yy = y.coerceIn(0, h - 1)
                    val p = src[yy * w + x]
                    sumR += Color.red(p); sumG += Color.green(p); sumB += Color.blue(p); count++
                }
                for (y in 0 until h) {
                    dst[y * w + x] = Color.rgb(sumR / count, sumG / count, sumB / count)
                    val addY = (y + radius + 1).coerceIn(0, h - 1)
                    val subY = (y - radius).coerceIn(0, h - 1)
                    val addP = src[addY * w + x]
                    val subP = src[subY * w + x]
                    sumR += Color.red(addP) - Color.red(subP)
                    sumG += Color.green(addP) - Color.green(subP)
                    sumB += Color.blue(addP) - Color.blue(subP)
                }
            }
        }
    }

    /** Grayscale (single-channel) box blur, used for Sauvola local-mean computation in B&W. */
    private fun boxBlurGray(src: IntArray, w: Int, h: Int, radius: Int): IntArray {
        val horiz = IntArray(w * h)
        for (y in 0 until h) {
            val rowOffset = y * w
            var sum = 0; var count = 0
            for (x in -radius..radius) {
                val xx = x.coerceIn(0, w - 1)
                sum += src[rowOffset + xx]; count++
            }
            for (x in 0 until w) {
                horiz[rowOffset + x] = sum / count
                val addX = (x + radius + 1).coerceIn(0, w - 1)
                val subX = (x - radius).coerceIn(0, w - 1)
                sum += src[rowOffset + addX] - src[rowOffset + subX]
            }
        }

        val vert = IntArray(w * h)
        for (x in 0 until w) {
            var sum = 0; var count = 0
            for (y in -radius..radius) {
                val yy = y.coerceIn(0, h - 1)
                sum += horiz[yy * w + x]; count++
            }
            for (y in 0 until h) {
                vert[y * w + x] = sum / count
                val addY = (y + radius + 1).coerceIn(0, h - 1)
                val subY = (y - radius).coerceIn(0, h - 1)
                sum += horiz[addY * w + x] - horiz[subY * w + x]
            }
        }
        return vert
    }
}