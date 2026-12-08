/** Names returned on one public page. The sheet asks for the next page. */
export const GUESTLIST_PAGE = 24

export type GuestlistPerson = {
  name: string
  imageUrl: string | null
}

export type PublicGuestlist = {
  count: number
  displayCount: string
  people: GuestlistPerson[]
  more: number
}
