/**
 * Optional: writes the built-in brand page content into brand_contents for any brand that has no row.
 * Not needed for the site to work (the built-in content is the fallback), but it makes the saved copy
 * visible in the database. Run after applying the brand_content migration:
 *   npx tsx prisma/seed-brand-content.ts
 */
import { PrismaClient } from '@prisma/client'
import { BRAND_KEYS, defaultBrandDoc } from '../lib/brand-doc'

async function main() {
  const prisma = new PrismaClient()
  for (const key of BRAND_KEYS) {
    const exists = await prisma.brandContent.findUnique({ where: { brandKey: key }, select: { id: true } })
    if (exists) { console.log(`${key}: already has a row, left alone`); continue }
    await prisma.brandContent.create({ data: { brandKey: key, data: JSON.parse(JSON.stringify(defaultBrandDoc(key))) } })
    console.log(`${key}: seeded`)
  }
  await prisma.$disconnect()
}
main().catch((e) => { console.error(e); process.exit(1) })
