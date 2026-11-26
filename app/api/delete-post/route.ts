import { NextRequest, NextResponse } from 'next/server'
import { S3Client, DeleteObjectCommand, ListObjectsV2Command } from '@aws-sdk/client-s3'
import { createClient } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'

const s3 = new S3Client({
  region: 'auto',
  endpoint: `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
  credentials: {
    accessKeyId: process.env.R2_ACCESS_KEY_ID ?? '',
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY ?? '',
  },
})

async function wipeUploadFolder(postId: string) {
  const prefix = `uploads/${postId}/`
  try {
    const listed = await s3.send(
      new ListObjectsV2Command({ Bucket: process.env.R2_BUCKET_NAME, Prefix: prefix })
    )
    for (const obj of listed.Contents ?? []) {
      if (!obj.Key) continue
      await s3.send(new DeleteObjectCommand({ Bucket: process.env.R2_BUCKET_NAME, Key: obj.Key }))
    }
  } catch (err) {
    console.error('업로드 폴더 정리 실패:', prefix, err)
  }
}

export async function POST(request: NextRequest) {
  try {
    const { ids } = await request.json()
    if (!Array.isArray(ids) || ids.length === 0) {
      return NextResponse.json({ deleted: [] })
    }

    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) {
      return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
    }

    // RLS가 본인 글만 지우도록 보장한다
    const { data, error } = await supabase
      .from('posts')
      .delete()
      .in('id', ids)
      .select('id')

    if (error) {
      console.error('게시물 삭제 실패:', error.message, error.code, error.details)
      return NextResponse.json({ error: 'delete failed' }, { status: 500 })
    }

    const deleted = (data ?? []).map((r) => r.id as string)
    await Promise.all(deleted.map(wipeUploadFolder))

    return NextResponse.json({ deleted })
  } catch (err) {
    console.error('삭제 요청 처리 실패:', err)
    return NextResponse.json({ error: 'delete failed' }, { status: 500 })
  }
}