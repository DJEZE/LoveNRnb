import { notFound } from 'next/navigation'

/** Any other address here gets the Fifty Hospitality "not found" page instead of the LoveNRnB one. */
export const generateStaticParams = () => []
export const metadata = { title: 'Page not found', robots: { index: false } }
export default function Missing() { notFound() }
