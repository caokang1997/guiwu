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
