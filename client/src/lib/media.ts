import Taro from '@tarojs/taro'

function isCancel(error: unknown): boolean {
  const message = (error as { errMsg?: string })?.errMsg || (error instanceof Error ? error.message : '')
  return /cancel/i.test(message)
}

/**
 * 调起拍照或相册选择，并统一拿到底层 File 对象，便于直接上传到 WebAPI。
 * H5 端 Taro.chooseImage 返回的临时文件对象字段随版本略有差异，这里做了兼容处理。
 */
export async function pickImageFiles(
  count: number,
  sourceType: Array<'album' | 'camera'> = ['album', 'camera']
): Promise<File[]> {
  let res: Taro.chooseImage.SuccessCallbackResult
  try {
    res = await Taro.chooseImage({
      count: Math.max(1, Math.min(count, 6)),
      sizeType: ['compressed'],
      sourceType
    })
  } catch (error) {
    if (isCancel(error)) return []
    throw error
  }

  const files: File[] = []
  for (const temp of res.tempFiles || []) {
    const anyTemp = temp as unknown as {
      file?: Blob
      originalFileObj?: Blob
      originalFile?: Blob
      path?: string
    }
    let blob: Blob | undefined = anyTemp.file || anyTemp.originalFileObj || anyTemp.originalFile
    if (!(blob instanceof Blob) && temp.path) {
      try {
        const response = await fetch(temp.path)
        blob = await response.blob()
      } catch {
        blob = undefined
      }
    }
    if (blob instanceof Blob) {
      const type = blob.type || 'image/jpeg'
      const ext = type.includes('png') ? 'png' : type.includes('webp') ? 'webp' : 'jpg'
      files.push(new File([blob], `photo-${Date.now()}-${files.length}.${ext}`, { type }))
    }
  }
  return files
}

export interface CompressImageOptions {
  /** 压缩后最长边像素，默认 1600 */
  maxSide?: number
  /** JPEG 初始质量，默认 0.82 */
  quality?: number
  /** 目标最大体积（字节），超过时自动降低质量，默认 1.5MB */
  maxBytes?: number
}

interface DecodedImage {
  source: CanvasImageSource
  width: number
  height: number
  release: () => void
}

async function decodeImage(file: File): Promise<DecodedImage> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
      return {
        source: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        release: () => bitmap.close()
      }
    } catch {
      // 部分浏览器不支持 imageOrientation 参数或无法解码时，退回 <img> 方案
    }
  }

  const objectUrl = URL.createObjectURL(file)
  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image()
      el.onload = () => resolve(el)
      el.onerror = () => reject(new Error('图片解码失败'))
      el.src = objectUrl
    })
    return {
      source: image,
      width: image.naturalWidth,
      height: image.naturalHeight,
      release: () => URL.revokeObjectURL(objectUrl)
    }
  } catch (error) {
    URL.revokeObjectURL(objectUrl)
    throw error
  }
}

function canvasToBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), 'image/jpeg', quality)
  })
}

/**
 * 上传前在浏览器端压缩图片：
 * - 最长边限制为 1600px，等比缩小
 * - 转成 JPEG，质量从 0.82 起逐步下调，尽量控制在 1.5MB 内
 * - GIF / 解码失败 / 压缩后反而变大时保留原图，保证上传不失败
 */
export async function compressImageFile(file: File, options: CompressImageOptions = {}): Promise<File> {
  const { maxSide = 1600, quality = 0.82, maxBytes = 1.5 * 1024 * 1024 } = options
  if (!file.type.startsWith('image/') || file.type === 'image/gif') return file
  if (typeof document === 'undefined') return file

  try {
    const decoded = await decodeImage(file)
    try {
      if (!decoded.width || !decoded.height) return file
      const scale = Math.min(1, maxSide / Math.max(decoded.width, decoded.height))
      const width = Math.max(1, Math.round(decoded.width * scale))
      const height = Math.max(1, Math.round(decoded.height * scale))

      const canvas = document.createElement('canvas')
      canvas.width = width
      canvas.height = height
      const context = canvas.getContext('2d')
      if (!context) return file
      context.imageSmoothingEnabled = true
      context.imageSmoothingQuality = 'high'
      // 铺白底，避免透明 PNG 转 JPEG 后透明区域变黑
      context.fillStyle = '#ffffff'
      context.fillRect(0, 0, width, height)
      context.drawImage(decoded.source, 0, 0, width, height)

      let currentQuality = quality
      let blob = await canvasToBlob(canvas, currentQuality)
      while (blob && blob.size > maxBytes && currentQuality > 0.55) {
        currentQuality = Math.max(0.55, Number((currentQuality - 0.1).toFixed(2)))
        blob = await canvasToBlob(canvas, currentQuality)
      }
      if (!blob) return file

      // 原图本身已经是小尺寸常用格式且更小时，保留原图避免二次压缩变糊
      const keepOriginalType = /^image\/(jpeg|png|webp)$/i.test(file.type)
      if (keepOriginalType && blob.size >= file.size && file.size <= maxBytes) return file

      const baseName = (file.name || 'photo').replace(/\.[^.]+$/, '')
      return new File([blob], `${baseName}.jpg`, { type: 'image/jpeg', lastModified: Date.now() })
    } finally {
      decoded.release()
    }
  } catch {
    return file
  }
}
