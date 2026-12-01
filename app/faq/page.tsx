import type { Metadata } from 'next'
import { FAQContent } from './FAQContent'

export const metadata: Metadata = {
  title: 'FAQ — LoveNRnB',
  description: 'Frequently asked questions about LoveNRnB Fest, tickets, the venue experience, and how to partner with us.',
}

export default function FAQPage() {
  return <FAQContent />
}
