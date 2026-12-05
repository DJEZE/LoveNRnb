import { importPKCS8, SignJWT } from 'jose'
import { SAMPLE_BANNER, siteOrigin } from './config'
import { isPoshVipUrl } from './posh'
import { getPrisma } from './db'
import { loadSigningKeys, signTicketToken } from './qr'

export type WalletTicket = {
  id: string
  eventId: string
  ownerName: string
  tokenVersion: number
  status: string
}

export type WalletOrder = {
  publicNumber: string
  email: string
  event: {
    id: string
    slug: string
    name: string
    agePolicy: string
    isSample: boolean
    startsAt: Date
    doorsAt: Date
    heroImageUrl: string | null
    venue: {
      name: string
      address: string
      city: string
      state: string
      postalCode: string
      timezone: string
    }
  }
  tickets: WalletTicket[]
}

type WalletConfig = {
  issuerId: string
  email: string
  privateKey: string
}

function walletConfig(): WalletConfig | null {
  const issuerId = process.env.GOOGLE_WALLET_ISSUER_ID?.trim()
  const email = process.env.GOOGLE_WALLET_SERVICE_ACCOUNT_EMAIL?.trim()
  const privateKey = process.env.GOOGLE_WALLET_SERVICE_ACCOUNT_PRIVATE_KEY?.trim()
  if (!issuerId || !email || !privateKey) {
    if (issuerId || email || privateKey) {
      console.error(JSON.stringify({
        level: 'error',
        msg: 'google_wallet_incomplete',
        detail: 'Set GOOGLE_WALLET_ISSUER_ID, GOOGLE_WALLET_SERVICE_ACCOUNT_EMAIL, and GOOGLE_WALLET_SERVICE_ACCOUNT_PRIVATE_KEY together. The pass link is omitted.',
      }))
    }
    return null
  }
  return {
    issuerId,
    email,
    privateKey: privateKey.includes('\\n') ? privateKey.replace(/\\n/g, '\n') : privateKey,
  }
}

function suffix(value: string): string {
  const cleaned = value.replace(/[^A-Za-z0-9._-]/g, '')
  return cleaned.slice(0, 64) || 'ticket'
}

export function googlePassId(issuerId: string, ticketId: string): string {
  return `${issuerId}.${suffix(ticketId)}`
}

/**
 * Demo save link. Google shows a test label until the issuer is approved.
 * Returns null when the issuer account is not configured.
 */
export async function googleWalletSaveUrl(order: WalletOrder, tickets = order.tickets): Promise<string | null> {
  const config = walletConfig()
  if (!config) return null
  const active = tickets.filter((ticket) => ticket.status === 'issued')
  if (active.length === 0) return null

  try {
    const keys = loadSigningKeys()
    const classId = `${config.issuerId}.lovenrnb_${suffix(order.event.slug)}`
    const objects = active.map((ticket) => {
      const token = signTicketToken({
        tid: ticket.id,
        eid: ticket.eventId,
        v: ticket.tokenVersion,
        kid: keys.kid,
      }, keys)
      return {
        id: googlePassId(config.issuerId, ticket.id),
        classId,
        state: 'ACTIVE',
        ticketHolderName: ticket.ownerName,
        ticketNumber: order.publicNumber,
        barcode: {
          type: 'QR_CODE',
          value: token,
          alternateText: order.publicNumber,
        },
        textModulesData: [
          { header: 'Order', body: order.publicNumber },
          { header: 'Age', body: order.event.agePolicy },
          ...(order.event.isSample ? [{ header: 'Sample', body: SAMPLE_BANNER }] : []),
        ],
      }
    })

    const heroUrl = order.event.heroImageUrl
    const hero = heroUrl?.startsWith('https://') && !isPoshVipUrl(heroUrl)
      ? { heroImage: { sourceUri: { uri: heroUrl } } }
      : {}

    const payload = {
      eventTicketClasses: [
        {
          id: classId,
          issuerName: 'LoveNRnB',
          reviewStatus: 'UNDER_REVIEW',
          eventName: {
            defaultValue: { language: 'en-US', value: order.event.name },
          },
          venue: {
            name: { defaultValue: { language: 'en-US', value: order.event.venue.name } },
            address: {
              defaultValue: {
                language: 'en-US',
                value: `${order.event.venue.address}, ${order.event.venue.city}, ${order.event.venue.state} ${order.event.venue.postalCode}`,
              },
            },
          },
          dateTime: { start: order.event.startsAt.toISOString() },
          hexBackgroundColor: '#CC0000',
          ...hero,
        },
      ],
      eventTicketObjects: objects,
    }

    const key = await importPKCS8(config.privateKey, 'RS256')
    const jwt = await new SignJWT({
      typ: 'savetowallet',
      origins: [siteOrigin()],
      payload,
    })
      .setProtectedHeader({ alg: 'RS256', typ: 'JWT' })
      .setIssuer(config.email)
      .setAudience('google')
      .setIssuedAt()
      .sign(key)

    const prisma = getPrisma()
    for (const ticket of active) {
      await prisma.ticket.update({
        where: { id: ticket.id },
        data: { googlePassId: googlePassId(config.issuerId, ticket.id) },
      })
    }

    return `https://pay.google.com/gp/v/save/${jwt}`
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Google Wallet link failed'
    console.error(JSON.stringify({
      level: 'error',
      msg: 'google_wallet_failed',
      order: order.publicNumber,
      error: message.slice(0, 300),
    }))
    return null
  }
}
