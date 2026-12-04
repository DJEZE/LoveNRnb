import { resendTicketEmail } from '../lib/tickets/email'

const publicNumber = process.argv[2]
if (!publicNumber) {
  console.error('Usage: npx tsx scripts/resend-ticket-email.ts <public order number>')
  process.exit(1)
}

resendTicketEmail(publicNumber)
  .then((result) => {
    console.log(JSON.stringify(result))
  })
  .catch((error) => {
    console.error(error instanceof Error ? error.message : error)
    process.exit(1)
  })
