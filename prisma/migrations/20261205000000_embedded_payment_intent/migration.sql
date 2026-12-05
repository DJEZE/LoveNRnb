-- On-page wallet and card checkout use a PaymentIntent and may have no Checkout Session.
ALTER TABLE "orders" ALTER COLUMN "stripe_checkout_session_id" DROP NOT NULL;

ALTER TABLE "inventory_holds" ADD COLUMN "stripe_payment_intent_id" TEXT;

CREATE INDEX "inventory_holds_stripe_payment_intent_id_idx"
  ON "inventory_holds"("stripe_payment_intent_id");
