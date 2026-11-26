import { NextRequest, NextResponse } from 'next/server'
import {
  S3Client,
  DeleteObjectCommand,
  ListObjectsV2Command,
} from '@aws-sdk/client-s3'

export const dynamic = 'force-dynamic'

const s3 = new S3Client({
  region: 'auto',
  endpoint: `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
  credentials: {
    accessKeyId: process.env.R2_ACCESS_KEY_ID ?? '',
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY ?? '',
  },
})

/** 공개 URL에서 R2 객체 키를 뽑아낸다 */
function keyFromUrl(url: string): string | null {
  const base = process.env.NEXT_PUBLIC_R2_PUBLIC_URL
  if (!base || !url.startsWith(base)) return null
  const key = url.slice(base.length).replace(/^\//, '')
  return key || null
}

async function deleteKeys(keys: string[]): Promise<number> {
  let deleted = 0
  for (const key of keys) {
    try {
      await s3.send(new DeleteObjectCommand({ Bucket: process.env.R2_BUCKET_NAME, Key: key }))
      deleted++
    } catch (err) {
      console.error('R2 객체 삭제 실패:', key, err)
    }
  }
  return deleted
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const urls: string[] = Array.isArray(body.urls) ? body.urls : []
    const prefix: string | undefined = body.prefix
    const keepUrls: string[] = Array.isArray(body.keepUrls) ? body.keepUrls : []

    // 1) 명시적으로 지정된 URL 삭제 (크롭 figure)
    const explicitKeys = urls
      .map((u) => keyFromUrl(String(u)))
      .filter((k): k is string => !!k)

    let deleted = await deleteKeys(explicitKeys)

    // 2) prefix 아래에서 본문에 없는 파일 정리 (업로드 이미지)
    if (prefix && /^uploads\/[A-Za-z0-9-]+\/$/.test(prefix)) {
      const keepKeys = new Set(
        keepUrls.map((u) => keyFromUrl(String(u))).filter((k): k is string => !!k)
      )

      const listed = await s3.send(
        new ListObjectsV2Command({ Bucket: process.env.R2_BUCKET_NAME, Prefix: prefix })
      )

      const orphans = (listed.Contents ?? [])
        .map((o) => o.Key)
        .filter((k): k is string => !!k)
        .filter((k) => !keepKeys.has(k))

      deleted += await deleteKeys(orphans)
    }

    return NextResponse.json({ deleted })
  } catch (err) {
    console.error('삭제 요청 처리 실패:', err)
    return NextResponse.json({ error: 'delete failed' }, { status: 500 })
  }
}