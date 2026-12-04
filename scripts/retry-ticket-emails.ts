import { retryDueTicketEmails } from '../lib/tickets/email'

retryDueTicketEmails()
  .then((results) => {
    console.log(JSON.stringify(results))
  })
  .catch((error) => {
    console.error(error instanceof Error ? error.message : error)
    process.exit(1)
  })
