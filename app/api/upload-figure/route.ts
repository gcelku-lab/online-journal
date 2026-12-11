import { NextRequest, NextResponse } from 'next/server'
import { PutObjectCommand } from '@aws-sdk/client-s3'
import { createClient } from '@/lib/supabase/server'
import { s3, BUCKET, publicUrlOf } from '@/lib/storage/s3'

export const dynamic = 'force-dynamic'

const MAX_SIZE = 10 * 1024 * 1024 // 10MB

const FIGURE_KEY = /^figures\/[A-Za-z0-9_]+\/[A-Za-z0-9_]+\.png$/
const UPLOAD_KEY = /^uploads\/([A-Za-z0-9-]+)\/[0-9]+\.[A-Za-z0-9]+$/

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) {
      return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
    }

    const formData = await request.formData()
    const file = formData.get('file') as File | null
    const key = formData.get('key') as string | null

    if (!file || !key) {
      return NextResponse.json({ error: 'file and key are required' }, { status: 400 })
    }

    if (!file.type.startsWith('image/') || file.size > MAX_SIZE) {
      return NextResponse.json({ error: 'invalid file' }, { status: 400 })
    }

    const uploadMatch = key.match(UPLOAD_KEY)
    if (!FIGURE_KEY.test(key) && !uploadMatch) {
      return NextResponse.json({ error: 'invalid key' }, { status: 400 })
    }

    if (uploadMatch) {
      const postId = uploadMatch[1]
      const { data: post } = await supabase
        .from('posts')
        .select('id')
        .eq('id', postId)
        .eq('author_id', user.id)
        .maybeSingle()
      if (!post) {
        return NextResponse.json({ error: 'forbidden' }, { status: 403 })
      }
    }

    const buffer = Buffer.from(await file.arrayBuffer())

    await s3.send(
      new PutObjectCommand({
        Bucket: BUCKET,
        Key: key,
        Body: buffer,
        ContentType: file.type || 'image/png',
      })
    )

    return NextResponse.json({ url: publicUrlOf(key) })
  } catch (err) {
    console.error('이미지 업로드 실패:', err)
    return NextResponse.json({ error: 'upload failed' }, { status: 500 })
  }
}