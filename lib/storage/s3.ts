import { S3Client } from '@aws-sdk/client-s3'
const customEndpoint = process.env.S3_ENDPOINT

export const s3 = new S3Client({
  region: 'auto',
  endpoint: customEndpoint || `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
  forcePathStyle: !!customEndpoint,
  credentials: {
    accessKeyId: process.env.R2_ACCESS_KEY_ID ?? '',
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY ?? '',
  },
})

export const BUCKET = process.env.R2_BUCKET_NAME

/** 사람들이 그림을 볼 때 쓰는 공개 주소의 앞부분 (끝에 / 없음) */
export const PUBLIC_BASE = (process.env.NEXT_PUBLIC_R2_PUBLIC_URL ?? '').replace(/\/$/, '')

/** 저장소 안의 파일 이름(key)으로 공개 주소를 만든다 */
export function publicUrlOf(key: string): string {
  return `${PUBLIC_BASE}/${key}`
}

/** 공개 주소에서 저장소 안의 파일 이름(key)을 뽑아낸다 */
export function keyFromUrl(url: string): string | null {
  if (!PUBLIC_BASE || !url.startsWith(PUBLIC_BASE + '/')) return null
  const key = url.slice(PUBLIC_BASE.length + 1)
  return key || null
}