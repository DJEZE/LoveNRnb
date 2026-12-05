-- Wallet buyers keep a phone on every ticket, not only on the order.
ALTER TABLE "tickets" ADD COLUMN "owner_phone" TEXT;
