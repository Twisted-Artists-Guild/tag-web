import { useCallback, useEffect, useState } from "react"
import { getApiErrorMessage } from "@/utils/venue-form"
import {
  activeOwnershipTotal,
  buildEmploymentRequest,
  buildOwnershipRequest,
  buildPersonRequest,
  describeEmployment,
  describeOwnership,
  emptyEmploymentForm,
  emptyOwnershipForm,
  emptyPersonForm,
  roleLabel,
  toggleRole,
  validateEmploymentForm,
  validateOwnershipForm,
  validatePersonForm,
} from "@/utils/business-people"

const today = () => new Date().toISOString().slice(0, 10)

async function call(url, method, body) {
  const response = await fetch(url, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  })
  if (!response.ok) throw new Error(getApiErrorMessage(await response.text(), response.status, "save the change"))
  return response.status === 204 ? null : response.json()
}

function ErrorList({ errors }) {
  if (!errors.length) return null
  return (
    <div role="alert" className="alert alert-error py-2 text-sm">
      <ul className="list-disc pl-5">{errors.map((message) => <li key={message}>{message}</li>)}</ul>
    </div>
  )
}

function OwnershipForm({ data, people, onSubmit }) {
  const [form, setForm] = useState(emptyOwnershipForm())
  const [errors, setErrors] = useState([])
  const set = (name) => (event) => setForm((current) => ({ ...current, [name]: event.target.value }))

  const submit = async (event) => {
    event.preventDefault()
    const problems = validateOwnershipForm(form, activeOwnershipTotal(people, today()), today())
    setErrors(problems)
    if (problems.length) return
    try {
      await onSubmit(buildOwnershipRequest(form))
      setForm(emptyOwnershipForm())
    } catch (error) {
      setErrors([error.message])
    }
  }

  return (
    <form onSubmit={submit} className="space-y-2" noValidate>
      <ErrorList errors={errors} />
      <div className="flex flex-wrap items-end gap-2">
        <label className="form-control">
          <span className="label-text text-xs">Role</span>
          <select className="select select-bordered select-sm" value={form.role} onChange={set("role")}>
            <option value="">Choose</option>
            {data.ownershipRoles.map((role) => <option key={role} value={role}>{role}</option>)}
          </select>
        </label>
        <label className="form-control">
          <span className="label-text text-xs">Percent (optional)</span>
          <input type="number" min="0" max="100" step="0.01" className="input input-bordered input-sm w-24" value={form.ownershipPercent} onChange={set("ownershipPercent")} />
        </label>
        <label className="form-control">
          <span className="label-text text-xs">Effective date</span>
          <input type="date" className="input input-bordered input-sm" value={form.effectiveDate} onChange={set("effectiveDate")} />
        </label>
        <label className="form-control">
          <span className="label-text text-xs">End date (optional)</span>
          <input type="date" className="input input-bordered input-sm" value={form.endDate} onChange={set("endDate")} />
        </label>
        <button type="submit" className="btn btn-sm btn-outline">Add ownership</button>
      </div>
    </form>
  )
}

function EmploymentForm({ data, onSubmit }) {
  const [form, setForm] = useState(emptyEmploymentForm())
  const [errors, setErrors] = useState([])
  const set = (name) => (event) => setForm((current) => ({ ...current, [name]: event.target.value }))

  const submit = async (event) => {
    event.preventDefault()
    const problems = validateEmploymentForm(form)
    setErrors(problems)
    if (problems.length) return
    try {
      await onSubmit(buildEmploymentRequest(form))
      setForm(emptyEmploymentForm())
    } catch (error) {
      setErrors([error.message])
    }
  }

  return (
    <form onSubmit={submit} className="space-y-2" noValidate>
      <ErrorList errors={errors} />
      <div className="flex flex-wrap items-end gap-2">
        <label className="form-control">
          <span className="label-text text-xs">Status</span>
          <select className="select select-bordered select-sm" value={form.status} onChange={set("status")}>
            {data.employmentStatuses.map((status) => <option key={status} value={status}>{status}</option>)}
          </select>
        </label>
        <label className="form-control">
          <span className="label-text text-xs">Job title</span>
          <input className="input input-bordered input-sm" maxLength={100} value={form.jobTitle} onChange={set("jobTitle")} />
        </label>
        <label className="form-control">
          <span className="label-text text-xs">Hire date</span>
          <input type="date" className="input input-bordered input-sm" value={form.hireDate} onChange={set("hireDate")} />
        </label>
        <label className="form-control">
          <span className="label-text text-xs">End date (optional)</span>
          <input type="date" className="input input-bordered input-sm" value={form.endDate} onChange={set("endDate")} />
        </label>
        <button type="submit" className="btn btn-sm btn-outline">Add employment</button>
      </div>
    </form>
  )
}

function PersonCard({ person, data, people, base, onChange, onRemove, run }) {
  const personUrl = `${base}/${person.personId}`
  const isMember = person.userId != null

  return (
    <article className="card bg-base-100 border border-base-300">
      <div className="card-body gap-3 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-semibold">{person.displayName}</h3>
            <p className="text-xs text-base-content/70">
              {isMember ? "TAG member" : "External contact"}
              {person.email ? ` · ${person.email}` : ""}
              {person.phone ? ` · ${person.phone}` : ""}
            </p>
          </div>
          <button type="button" className="btn btn-ghost btn-xs" onClick={() => window.confirm(`Remove ${person.displayName} from this business?`) && onRemove(person)}>
            Remove
          </button>
        </div>

        <div>
          <p className="text-sm font-medium">Roles</p>
          <div className="flex flex-wrap gap-x-4 gap-y-1">
            {data.roleCodes.map((code) => {
              const disabled = !isMember && code === "ADMINISTRATOR"
              return (
                <label key={code} className={`label cursor-pointer gap-2 py-0 ${disabled ? "opacity-50" : ""}`}>
                  <input
                    type="checkbox"
                    className="checkbox checkbox-xs"
                    disabled={disabled}
                    checked={person.roles.includes(code)}
                    onChange={(event) => run(() => call(`${personUrl}/roles`, "PUT", { roles: toggleRole(person.roles, code, event.target.checked) }), onChange)}
                  />
                  <span className="label-text text-xs">{roleLabel(code)}</span>
                </label>
              )
            })}
          </div>
          {!isMember && <p className="text-xs text-base-content/60">Only TAG members can be administrators.</p>}
        </div>

        <div>
          <p className="text-sm font-medium">Ownership</p>
          <ul className="space-y-1">
            {person.ownerships.map((ownership) => (
              <li key={ownership.ownershipId} className="flex items-center justify-between gap-2 text-sm">
                <span>{describeOwnership(ownership)}</span>
                <button type="button" className="btn btn-ghost btn-xs" onClick={() => run(() => call(`${personUrl}/ownerships/${ownership.ownershipId}`, "DELETE"), onChange)}>Remove</button>
              </li>
            ))}
          </ul>
          <OwnershipForm data={data} people={people} onSubmit={(body) => run(() => call(`${personUrl}/ownerships`, "POST", body), onChange, true)} />
        </div>

        <div>
          <p className="text-sm font-medium">Employment</p>
          <ul className="space-y-1">
            {person.employments.map((employment) => (
              <li key={employment.employmentId} className="flex items-center justify-between gap-2 text-sm">
                <span>{describeEmployment(employment)}</span>
                <button type="button" className="btn btn-ghost btn-xs" onClick={() => run(() => call(`${personUrl}/employments/${employment.employmentId}`, "DELETE"), onChange)}>Remove</button>
              </li>
            ))}
          </ul>
          <EmploymentForm data={data} onSubmit={(body) => run(() => call(`${personUrl}/employments`, "POST", body), onChange, true)} />
        </div>
      </div>
    </article>
  )
}

export default function BusinessPeoplePanel({ businessId }) {
  const base = `/api/Business/${businessId}/people`
  const [data, setData] = useState(null)
  const [message, setMessage] = useState("")
  const [form, setForm] = useState(emptyPersonForm())
  const [formErrors, setFormErrors] = useState([])

  const load = useCallback(async () => {
    try {
      setData(await call(base, "GET"))
      setMessage("")
    } catch (error) {
      setMessage(error.message)
    }
  }, [base])

  useEffect(() => {
    let cancelled = false
    call(base, "GET")
      .then((loaded) => !cancelled && setData(loaded))
      .catch((error) => !cancelled && setMessage(error.message))
    return () => {
      cancelled = true
    }
  }, [base])

  // Runs a change, then reloads the list. With rethrow, the caller shows the error next to its own form.
  const run = async (action, after, rethrow = false) => {
    try {
      await action()
      setMessage("")
      await after()
    } catch (error) {
      if (rethrow) throw error
      setMessage(error.message)
    }
  }

  const addPerson = async (event) => {
    event.preventDefault()
    const problems = validatePersonForm(form)
    setFormErrors(problems)
    if (problems.length) return
    try {
      await call(base, "POST", buildPersonRequest(form))
      setForm(emptyPersonForm())
      await load()
    } catch (error) {
      setFormErrors([error.message])
    }
  }

  const set = (name) => (event) => setForm((current) => ({ ...current, [name]: event.target.value }))

  return (
    <section className="space-y-4" aria-labelledby="business-people-heading">
      <div>
        <h2 id="business-people-heading" className="text-2xl font-bold text-primary">People</h2>
        <p className="text-sm text-base-content/75">
          Owners, employees and administrators. Each is separate: being an owner or employee does not give access, only the Administrator role does.
        </p>
      </div>

      {message && <div role="alert" className="alert alert-error text-sm">{message}</div>}
      {!data && !message && <p>Loading…</p>}

      {data && (
        <>
          {data.people.length === 0 && <p className="text-base-content/70">No people added yet.</p>}
          {data.people.map((person) => (
            <PersonCard key={person.personId} person={person} data={data} people={data.people} base={base} onChange={load} run={run} onRemove={(item) => run(() => call(`${base}/${item.personId}`, "DELETE"), load)} />
          ))}

          <form onSubmit={addPerson} className="card bg-base-200 border border-base-300" noValidate>
            <div className="card-body gap-3 p-4">
              <h3 className="font-semibold">Add a person</h3>
              <ErrorList errors={formErrors} />
              <div className="flex gap-4">
                <label className="label cursor-pointer gap-2">
                  <input type="radio" className="radio radio-sm" checked={form.kind === "external"} onChange={() => setForm({ ...form, kind: "external" })} />
                  <span className="label-text">External contact</span>
                </label>
                <label className="label cursor-pointer gap-2">
                  <input type="radio" className="radio radio-sm" checked={form.kind === "member"} onChange={() => setForm({ ...form, kind: "member" })} />
                  <span className="label-text">TAG member</span>
                </label>
              </div>
              {form.kind === "member" ? (
                <label className="form-control md:max-w-xs">
                  <span className="label-text">Member user id</span>
                  <input className="input input-bordered input-sm" inputMode="numeric" value={form.userId} onChange={set("userId")} />
                </label>
              ) : (
                <div className="grid gap-2 md:grid-cols-3">
                  <label className="form-control">
                    <span className="label-text">Name *</span>
                    <input className="input input-bordered input-sm" maxLength={200} value={form.displayName} onChange={set("displayName")} />
                  </label>
                  <label className="form-control">
                    <span className="label-text">Email</span>
                    <input type="email" className="input input-bordered input-sm" maxLength={254} value={form.email} onChange={set("email")} />
                  </label>
                  <label className="form-control">
                    <span className="label-text">Phone</span>
                    <input type="tel" className="input input-bordered input-sm" maxLength={30} value={form.phone} onChange={set("phone")} />
                  </label>
                </div>
              )}
              <div><button type="submit" className="btn btn-primary btn-sm">Add person</button></div>
            </div>
          </form>
        </>
      )}
    </section>
  )
}
