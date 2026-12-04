import { PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()

const venueId = 'seed_venue_example_hall'
const eventId = 'seed_event_sample_example_hall'
const gaId = 'seed_tier_sample_ga'
const vipId = 'seed_tier_sample_vip'

async function main() {
  if (process.env.SEED_SAMPLE_EVENT !== 'yes') {
    throw new Error('Refusing to seed. Set SEED_SAMPLE_EVENT=yes and point DATABASE_URL at the preview database, not production.')
  }
  if (!process.env.DATABASE_URL || !process.env.DIRECT_URL) {
    throw new Error('Missing DATABASE_URL or DIRECT_URL')
  }

  const doorsAt = new Date('2099-09-10T02:00:00.000Z')
  const endsAt = new Date('2099-09-10T06:00:00.000Z')

  await prisma.venue.upsert({
    where: { id: venueId },
    update: {
      name: 'The Example Hall',
      address: '100 Sample Street',
      city: 'Houston',
      state: 'TX',
      postalCode: '00000',
      timezone: 'America/Chicago',
      internalNotes: 'Fake venue for the sample checkout. Not a real room.',
    },
    create: {
      id: venueId,
      name: 'The Example Hall',
      address: '100 Sample Street',
      city: 'Houston',
      state: 'TX',
      postalCode: '00000',
      timezone: 'America/Chicago',
      internalNotes: 'Fake venue for the sample checkout. Not a real room.',
    },
  })

  await prisma.event.upsert({
    where: { id: eventId },
    update: {
      name: 'SAMPLE EVENT - not real',
      status: 'published',
      salesMode: 'onsale',
      confirmation: 'founder_confirmed',
      feeMode: 'all_in',
      isSample: true,
      doorsAt,
      startsAt: doorsAt,
      endsAt,
      agePolicy: '18+',
      ageMinimum: 18,
      description: 'Example Hall Night. Sample Artist and Sample DJ. This is not a real lineup and not a real LoveNRnB show.',
      heroImageUrl: null,
      publishedAt: new Date('2026-12-01T00:00:00.000Z'),
    },
    create: {
      id: eventId,
      slug: 'sample-example-hall',
      name: 'SAMPLE EVENT - not real',
      status: 'published',
      salesMode: 'onsale',
      venueId,
      confirmation: 'founder_confirmed',
      feeMode: 'all_in',
      isSample: true,
      doorsAt,
      startsAt: doorsAt,
      endsAt,
      agePolicy: '18+',
      ageMinimum: 18,
      description: 'Example Hall Night. Sample Artist and Sample DJ. This is not a real lineup and not a real LoveNRnB show.',
      heroImageUrl: null,
      publishedAt: new Date('2026-12-01T00:00:00.000Z'),
    },
  })

  await prisma.ticketType.upsert({
    where: { id: gaId },
    update: {
      name: 'Sample GA',
      priceCents: 2500,
      isActive: true,
    },
    create: {
      id: gaId,
      eventId,
      name: 'Sample GA',
      kind: 'ga',
      priceCents: 2500,
      currency: 'usd',
      inventoryCap: 40,
      admits: 1,
      minPerOrder: 1,
      maxPerOrder: 6,
      sortOrder: 1,
    },
  })

  await prisma.ticketType.upsert({
    where: { id: vipId },
    update: {
      name: 'Sample VIP',
      priceCents: 7500,
      isActive: true,
    },
    create: {
      id: vipId,
      eventId,
      name: 'Sample VIP',
      kind: 'vip',
      priceCents: 7500,
      currency: 'usd',
      inventoryCap: 10,
      admits: 1,
      minPerOrder: 1,
      maxPerOrder: 4,
      sortOrder: 2,
    },
  })

  console.log('Seeded SAMPLE EVENT - not real at /e/sample-example-hall')
}

main()
  .catch((error) => {
    console.error(error instanceof Error ? error.message : error)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
