import { Elements, CardElement, useElements, useStripe } from "@stripe/react-stripe-js"
import { loadStripe } from "@stripe/stripe-js"
import { useEffect, useMemo, useState } from "react"
import { formatPrice } from "@/utils/event-ticket-types"
import { startTicketPayment } from "@/utils/event-tickets"

// Pays for held tickets by card. The server prices the cart and starts the payment; the card is confirmed with Stripe straight from the
// browser (the card number never reaches our servers). onPaid gets the payment id once Stripe says it succeeded, and the parent then
// places the order, which the server only does after checking that payment itself.
function CardForm({ amountCents, disabled, buyerName, onPaid, onError, onBusy }) {
  const stripe = useStripe()
  const elements = useElements()
  const [processing, setProcessing] = useState(false)

  const pay = async (event) => {
    event.preventDefault()
    if (!stripe || !elements || processing) return
    setProcessing(true)
    onBusy?.(true)
    try {
      const started = await startTicketPayment()
      if (!started.ok) throw new Error(started.message)
      const result = await stripe.confirmCardPayment(started.data.clientSecret, {
        payment_method: { card: elements.getElement(CardElement), billing_details: { name: buyerName || undefined } },
      })
      if (result.error) throw new Error(result.error.message || "Your card was not accepted.")
      if (result.paymentIntent?.status !== "succeeded") throw new Error("Your payment did not complete.")
      await onPaid(started.data.paymentIntentId)
    } catch (error) {
      onError(error?.message || "Your payment could not be completed.")
    } finally {
      setProcessing(false)
      onBusy?.(false)
    }
  }

  return (
    <form onSubmit={pay} className="space-y-3" aria-label="Pay by card">
      <div className="rounded-box border border-base-300 p-3 bg-base-100"><CardElement options={{ hidePostalCode: false }} /></div>
      <button type="submit" className="btn btn-primary" disabled={disabled || processing || !stripe}>
        {processing ? "Processing…" : `Pay ${formatPrice(amountCents)}`}
      </button>
    </form>
  )
}

export default function TicketPaymentForm(props) {
  const [publishableKey, setPublishableKey] = useState("")
  const [error, setError] = useState("")
  const stripePromise = useMemo(() => (publishableKey ? loadStripe(publishableKey) : null), [publishableKey])

  useEffect(() => {
    let cancelled = false
    fetch("/api/stripe/config")
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("Card payments are not available right now."))))
      .then((data) => { if (!cancelled) setPublishableKey(String(data?.publishableKey || "")) })
      .catch((e) => { if (!cancelled) setError(e.message) })
    return () => { cancelled = true }
  }, [])

  if (error) return <div role="alert" className="alert alert-error"><span>{error}</span></div>
  if (!stripePromise) return <span className="loading loading-spinner loading-sm" aria-label="Loading card form" />
  return <Elements stripe={stripePromise}><CardForm {...props} /></Elements>
}
