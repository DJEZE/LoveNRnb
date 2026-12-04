const LABELS: Record<string, string> = {
  unauthorized: 'Please sign in again',
  malformed: 'Invalid QR code',
  unknown_key: 'Unknown ticket key',
  bad_signature: 'Ticket signature invalid',
  not_found: 'Ticket not found',
  version_mismatch: 'Ticket has been invalidated',
  void: 'Ticket voided',
  refunded: 'Ticket refunded',
  transferred: 'Ticket transferred',
  checked_in: 'Already checked in',
  scan_closed: 'Scanning closed',
}

export function scanReasonLabel(reason: string, httpStatus?: number): string {
  if (httpStatus === 401 || reason === 'unauthorized') return 'Please sign in again'
  return LABELS[reason] ?? reason
}
