import { Suspense } from 'react'
import { AdminScan } from './AdminScan'

export default function AdminScanPage() {
  return (
    <Suspense fallback={<div className="min-h-[100dvh] bg-black" />}>
      <AdminScan />
    </Suspense>
  )
}
