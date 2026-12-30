import './env'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { GET } from '../../app/api/mobile/brands/[key]/route'
import { defaultBrandDoc } from '../../lib/brand-doc'
import { resetDb, serial } from './helpers'

serial('the DJEZE & Friends art is only on that brand screen in the app', async () => {
  await resetDb()
  const hero = async (key: string) => (await (await GET(new Request('http://x'), { params: Promise.resolve({ key }) })).json()).brand.heroImage as string
  assert.match(await hero('baldkittyfridays'), /\/images\/brands\/djeze-and-friends-cover\.jpg$/)
  assert.ok(existsSync('public/images/brands/djeze-and-friends-cover.jpg'))
  assert.doesNotMatch(await hero('live'), /djeze/)
  // The Home tile and the website read this one.
  assert.equal(defaultBrandDoc('baldkittyfridays').heroImage, '/images/artists/djeze.jpg')
})
