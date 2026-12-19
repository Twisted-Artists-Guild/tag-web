import { useState } from "react"
import { useRouter } from "next/router"
import { getApiErrorMessage } from "@/utils/venue-form"
import {
  BUSINESS_STATUSES,
  NAME_MAX_LENGTH,
  buildBusinessRequest,
  changeCountry,
  formFromBusiness,
  maskTaxId,
  paymentMethodLabel,
  profileFor,
  taxIdRevealUrl,
  validateBusinessForm,
} from "@/utils/business-form"

const BUSINESS_API = "/api/Business"
const REVEAL_SECONDS = 30

const NO_PAYMENT_OPTIONS = { payeeTypes: [], paymentMethods: [], currencies: [] }

export default function BusinessForm({ profiles, business = null, paymentOptions = NO_PAYMENT_OPTIONS, owners = [] }) {
  const router = useRouter()
  const [form, setForm] = useState(() => formFromBusiness(business ?? { country: profiles[0]?.country ?? "US" }))
  const [errors, setErrors] = useState([])
  const [isSaving, setIsSaving] = useState(false)
  const profile = profileFor(profiles, form.country)

  const setField = (name) => (event) => setForm((current) => ({ ...current, [name]: event.target.value }))
  const setTaxId = (index, patch) =>
    setForm((current) => ({ ...current, taxIds: current.taxIds.map((row, i) => (i === index ? { ...row, ...patch } : row)) }))

  const usedTypes = new Set(form.taxIds.map((row) => row.typeCode))

  const [revealed, setRevealed] = useState({})
  const taxIdKey = (row) => `${row.typeCode}|${String(row.region ?? "").trim().toUpperCase()}`
  const hideTaxId = (row) => setRevealed((current) => ({ ...current, [taxIdKey(row)]: undefined }))
  const revealTaxId = async (row) => {
    try {
      const response = await fetch(taxIdRevealUrl(business.businessEntityID, row), { cache: "no-store" })
      if (!response.ok) {
        setErrors([getApiErrorMessage(await response.text(), response.status, "reveal the tax identifier")])
        return
      }
      const { value } = await response.json()
      setRevealed((current) => ({ ...current, [taxIdKey(row)]: value }))
      setTimeout(() => hideTaxId(row), REVEAL_SECONDS * 1000)
    } catch {
      setErrors(["Unable to reveal the tax identifier. Please try again."])
    }
  }
  const addableTypes = (profile?.taxIdTypes ?? []).filter((type) => type.requiresRegion || !usedTypes.has(type.code))

  const addTaxId = (typeCode) => {
    if (!typeCode) return
    setForm((current) => ({ ...current, taxIds: [...current.taxIds, { typeCode, region: "", value: "", lastFour: "" }] }))
  }

  const submit = async (event) => {
    event.preventDefault()
    const problems = validateBusinessForm(form, profile)
    setErrors(problems)
    if (problems.length) return

    setIsSaving(true)
    try {
      const response = await fetch(business ? `${BUSINESS_API}/${business.businessEntityID}` : BUSINESS_API, {
        method: business ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(buildBusinessRequest(form)),
      })
      if (!response.ok) {
        setErrors([getApiErrorMessage(await response.text(), response.status, "save the business")])
        return
      }
      await router.push(`/portal/business?notice=${business ? "updated" : "created"}`)
    } catch {
      setErrors(["Unable to save the business. Please try again."])
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <form onSubmit={submit} className="space-y-6" noValidate>
      {errors.length > 0 && (
        <div role="alert" className="alert alert-error">
          <ul className="list-disc pl-5">
            {errors.map((message) => (
              <li key={message}>{message}</li>
            ))}
          </ul>
        </div>
      )}

      <fieldset className="grid gap-4 md:grid-cols-2">
        <legend className="text-lg font-semibold mb-2">Identity</legend>
        <label className="form-control">
          <span className="label-text font-medium">Legal business name *</span>
          <input className="input input-bordered" value={form.legalName} maxLength={NAME_MAX_LENGTH} onChange={setField("legalName")} required />
        </label>
        <label className="form-control">
          <span className="label-text font-medium">Public-facing name</span>
          <input className="input input-bordered" value={form.publicName} maxLength={NAME_MAX_LENGTH} onChange={setField("publicName")} />
        </label>
        <label className="form-control">
          <span className="label-text font-medium">DBA / trade name</span>
          <input className="input input-bordered" value={form.dbaName} maxLength={NAME_MAX_LENGTH} onChange={setField("dbaName")} />
        </label>
        <label className="form-control">
          <span className="label-text font-medium">Status</span>
          <select className="select select-bordered" value={form.status} onChange={setField("status")}>
            {BUSINESS_STATUSES.map((status) => (
              <option key={status} value={status}>{status}</option>
            ))}
          </select>
        </label>
      </fieldset>

      <fieldset className="grid gap-4 md:grid-cols-2">
        <legend className="text-lg font-semibold mb-2">Structure and registration</legend>
        <label className="form-control">
          <span className="label-text font-medium">Country *</span>
          <select className="select select-bordered" value={form.country} onChange={(event) => setForm((current) => changeCountry(current, event.target.value))}>
            {profiles.map((item) => (
              <option key={item.country} value={item.country}>{item.country}</option>
            ))}
          </select>
        </label>
        <label className="form-control">
          <span className="label-text font-medium">State / province / territory</span>
          <input className="input input-bordered" value={form.stateOrProvince} maxLength={100} onChange={setField("stateOrProvince")} />
        </label>
        <label className="form-control">
          <span className="label-text font-medium">Business structure *</span>
          <select className="select select-bordered" value={form.structureCode} onChange={setField("structureCode")}>
            <option value="">Choose a structure</option>
            {(profile?.structures ?? []).map((structure) => (
              <option key={structure.code} value={structure.code}>{structure.label}</option>
            ))}
          </select>
        </label>
        <label className="form-control">
          <span className="label-text font-medium">Registration number</span>
          <input className="input input-bordered" value={form.registrationNumber} maxLength={100} onChange={setField("registrationNumber")} />
        </label>
        <label className="form-control">
          <span className="label-text font-medium">Formation date</span>
          <input type="date" className="input input-bordered" value={form.formationDate} onChange={setField("formationDate")} />
        </label>
      </fieldset>

      <fieldset className="space-y-3">
        <legend className="text-lg font-semibold mb-2">Tax information</legend>
        <label className="form-control md:max-w-md">
          <span className="label-text font-medium">Tax classification</span>
          <input className="input input-bordered" value={form.taxClassification} maxLength={100} onChange={setField("taxClassification")} />
        </label>
        <p className="text-sm text-base-content/70">
          Tax identifiers are encrypted when stored and shown masked. Leave a value blank to keep it. You can reveal a saved value for 30
          seconds; each reveal is recorded in the audit log.
        </p>
        {form.taxIds.map((row, index) => {
          const type = profile?.taxIdTypes.find((item) => item.code === row.typeCode)
          return (
            <div key={`${row.typeCode}-${index}`} className="flex flex-wrap items-end gap-3 rounded-box border border-base-300 p-3">
              <span className="font-medium min-w-40">{type?.label ?? row.typeCode}</span>
              {type?.requiresRegion && (
                <label className="form-control">
                  <span className="label-text">Province / state</span>
                  <input className="input input-bordered input-sm w-28" value={row.region} maxLength={3} onChange={(event) => setTaxId(index, { region: event.target.value })} />
                </label>
              )}
              <label className="form-control">
                <span className="label-text">{row.lastFour ? `Saved ${maskTaxId(row.lastFour)}, enter to replace` : "Value"}</span>
                <input
                  className="input input-bordered input-sm"
                  value={row.value}
                  maxLength={50}
                  autoComplete="off"
                  placeholder={type?.example ?? ""}
                  onChange={(event) => setTaxId(index, { value: event.target.value })}
                />
              </label>
              {business && row.lastFour && (
                <span className="flex items-center gap-2">
                  {revealed[taxIdKey(row)] ? (
                    <>
                      <code className="rounded bg-base-200 px-2 py-1 text-sm" data-testid="revealed-tax-id">{revealed[taxIdKey(row)]}</code>
                      <button type="button" className="btn btn-ghost btn-sm" onClick={() => hideTaxId(row)}>Hide</button>
                    </>
                  ) : (
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => revealTaxId(row)}>Reveal</button>
                  )}
                </span>
              )}
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setForm((current) => ({ ...current, taxIds: current.taxIds.filter((_, i) => i !== index) }))}>
                Remove
              </button>
            </div>
          )
        })}
        {addableTypes.length > 0 && (
          <select className="select select-bordered select-sm" value="" aria-label="Add a tax identifier" onChange={(event) => addTaxId(event.target.value)}>
            <option value="">Add a tax identifier</option>
            {addableTypes.map((type) => (
              <option key={type.code} value={type.code}>{type.label}</option>
            ))}
          </select>
        )}
      </fieldset>

      <fieldset className="grid gap-4 md:grid-cols-2">
        <legend className="text-lg font-semibold mb-2">Payment information</legend>
        <p className="md:col-span-2 text-sm text-base-content/70">
          Who gets paid and how. Bank account details are not collected here.
        </p>
        <label className="form-control">
          <span className="label-text font-medium">Payee name</span>
          <input className="input input-bordered" value={form.payeeName} maxLength={NAME_MAX_LENGTH} onChange={setField("payeeName")} />
        </label>
        <label className="form-control">
          <span className="label-text font-medium">Payment recipient type</span>
          <select className="select select-bordered" value={form.payeeType} onChange={setField("payeeType")}>
            <option value="">Not set</option>
            {paymentOptions.payeeTypes.map((type) => (
              <option key={type} value={type}>{type}</option>
            ))}
          </select>
        </label>
        <label className="form-control">
          <span className="label-text font-medium">Preferred payment method</span>
          <select className="select select-bordered" value={form.preferredPaymentMethod} onChange={setField("preferredPaymentMethod")}>
            <option value="">Not set</option>
            {paymentOptions.paymentMethods.map((method) => (
              <option key={method} value={method}>{paymentMethodLabel(method)}</option>
            ))}
          </select>
        </label>
        <label className="form-control">
          <span className="label-text font-medium">Preferred settlement currency</span>
          <select className="select select-bordered" value={form.settlementCurrency} onChange={setField("settlementCurrency")}>
            <option value="">Not set</option>
            {paymentOptions.currencies.map((currency) => (
              <option key={currency} value={currency}>{currency}</option>
            ))}
          </select>
        </label>
        {business ? (
          <label className="form-control md:col-span-2 md:max-w-md">
            <span className="label-text font-medium">Owner who receives payments</span>
            <select className="select select-bordered" value={form.paymentRecipientPersonId} onChange={setField("paymentRecipientPersonId")}>
              <option value="">Not set</option>
              {owners.map((owner) => (
                <option key={owner.personId} value={owner.personId}>{owner.displayName}</option>
              ))}
            </select>
            {owners.length === 0 && <span className="label-text-alt mt-1">Add an owner in the People section below, then reload this page to choose them here.</span>}
          </label>
        ) : (
          <p className="md:col-span-2 text-sm text-base-content/70">After you create the business, add its owners and choose who receives payments.</p>
        )}
      </fieldset>

      <div className="flex gap-3">
        <button type="submit" className="btn btn-primary" disabled={isSaving}>
          {isSaving ? "Saving…" : business ? "Save changes" : "Create business"}
        </button>
        <button type="button" className="btn btn-ghost" onClick={() => router.push("/portal/business")}>Cancel</button>
      </div>
    </form>
  )
}
