import { randomUUID } from 'crypto'
import { db, fail } from '@/lib/db'
import { isAdmin } from '@/lib/auth'

const TYPES = { 'image/webp': 'webp', 'image/jpeg': 'jpg', 'image/png': 'png' }

// Admin-only image upload → public URL in the Supabase "quiz-images" bucket.
// ponytail: replaced/removed images are never deleted; 1 GB free ≈ 12k shrunk images. Add cleanup if that fills.
export async function POST(req) {
  if (!isAdmin(req)) return fail('unauthorized', 401)
  const file = (await req.formData().catch(() => null))?.get('file')
  if (!file || typeof file === 'string') return fail('No file')
  const ext = TYPES[file.type]
  if (!ext) return fail('Only WebP, JPEG or PNG images')
  if (file.size > 2 * 1024 * 1024) return fail('Image is over 2 MB')

  const path = `${randomUUID()}.${ext}`
  const bucket = db().storage.from('quiz-images')
  const { error } = await bucket.upload(path, Buffer.from(await file.arrayBuffer()), {
    contentType: file.type,
    cacheControl: '31536000', // names are unique, so phones can cache forever
  })
  if (error) return fail(error.message, 500)
  return Response.json({ url: bucket.getPublicUrl(path).data.publicUrl })
}
