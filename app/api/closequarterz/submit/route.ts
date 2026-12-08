import { NextRequest, NextResponse } from 'next/server'
import { getPrisma } from '@/lib/tickets/db'

export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    const { name, email, type, city, genres, instagramUrl, youtubeUrl, spotifyUrl, bio, message } = body

    if (!name || !email || !type) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 })
    }

    await getPrisma().cQSubmission.create({
      data: {
        name: String(name).slice(0, 200),
        email: String(email).slice(0, 200),
        type: String(type).slice(0, 50),
        city: city ? String(city).slice(0, 100) : null,
        genres: Array.isArray(genres) ? genres.map(String) : [],
        instagramUrl: instagramUrl ? String(instagramUrl).slice(0, 500) : null,
        youtubeUrl: youtubeUrl ? String(youtubeUrl).slice(0, 500) : null,
        spotifyUrl: spotifyUrl ? String(spotifyUrl).slice(0, 500) : null,
        bio: bio ? String(bio).slice(0, 2000) : null,
        message: message ? String(message).slice(0, 2000) : null,
      },
    })

    return NextResponse.json({ ok: true })
  } catch (err) {
    console.error('CQ submit error:', err)
    return NextResponse.json({ error: 'Failed to submit' }, { status: 500 })
  }
}
