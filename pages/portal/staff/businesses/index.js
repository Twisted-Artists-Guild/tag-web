import Link from "next/link"
import { useState } from "react"
import { getServerSession } from "next-auth/next"
import TagSEO from "@/components/TagSEO"
import StaffContextNav from "@/components/portal/StaffContextNav"
import { authOptions } from "@/pages/api/auth/[...nextauth]"
import { isAdmin, isStaff } from "@/utils/authHelpers"
import { getApiErrorMessage } from "@/utils/venue-form"
import { appendPage, staffListUrl } from "@/utils/business-staff"

export default function StaffBusinessesPage() {
	const [search, setSearch] = useState("")
	const [items, setItems] = useState(null)
	const [nextCursor, setNextCursor] = useState(null)
	const [message, setMessage] = useState("")
	const [isLoading, setIsLoading] = useState(false)

	const pageMetaData = {
		title: "Staff Businesses",
		description: "Find and open any business.",
		keywords: "staff, business, portal",
		robots: "no-index, no-follow",
		og: { title: "Staff Businesses", description: "Find and open any business." },
	}

	const load = async ({ reset }) => {
		setIsLoading(true)
		setMessage("")
		try {
			const response = await fetch(staffListUrl({ search, after: reset ? null : nextCursor }), { cache: "no-store" })
			if (!response.ok) throw new Error(getApiErrorMessage(await response.text(), response.status, "load the businesses"))
			const page = await response.json()
			setItems((current) => appendPage(reset ? [] : current, page))
			setNextCursor(page.nextCursor ?? null)
		} catch (error) {
			setMessage(error.message)
		} finally {
			setIsLoading(false)
		}
	}

	return (
		<div className="min-h-screen bg-base-200 p-4 md:p-8">
			<TagSEO metadataProp={pageMetaData} canonicalSlug="portal/staff/businesses" />
			<StaffContextNav />
			<div className="mx-auto max-w-5xl space-y-6">
				<section className="card bg-base-100 shadow-lg border border-base-300">
					<div className="card-body gap-3">
						<p className="text-xs uppercase tracking-widest text-base-content/50">Staff</p>
						<h1 className="text-3xl font-bold text-primary">Businesses</h1>
						<p className="text-base-content/75">
							Every business on the platform. Tax identifiers are not listed here; revealing one on a business page is recorded in the audit log.
						</p>
						<form
							className="flex flex-wrap items-end gap-2"
							onSubmit={(event) => {
								event.preventDefault()
								load({ reset: true })
							}}
						>
							<label className="form-control">
								<span className="label-text">Search by legal, public or trade name</span>
								<input className="input input-bordered input-sm" value={search} maxLength={200} onChange={(event) => setSearch(event.target.value)} />
							</label>
							<button type="submit" className="btn btn-primary btn-sm" disabled={isLoading}>Search</button>
							<Link href="/portal/staff" className="btn btn-outline btn-sm">Staff Portal Home</Link>
						</form>
					</div>
				</section>

				{message && <div role="alert" className="alert alert-error">{message}</div>}
				{items === null && !message && <p className="text-base-content/70">Press Search to list businesses. Leave the box empty to list all.</p>}
				{items?.length === 0 && <p className="text-base-content/70">No businesses found.</p>}

				{items?.length > 0 && (
					<section className="card bg-base-100 shadow border border-base-300">
						<div className="card-body overflow-x-auto">
							<table className="table table-sm">
								<thead>
									<tr><th>Name</th><th>Country</th><th>Structure</th><th>Status</th><th>Artists</th><th>Venues</th><th>Created by</th><th></th></tr>
								</thead>
								<tbody>
									{items.map((business) => (
										<tr key={business.businessEntityId}>
											<td>
												<div className="font-medium">{business.name}</div>
												{business.name !== business.legalName && <div className="text-xs text-base-content/60">{business.legalName}</div>}
											</td>
											<td>{business.country}</td>
											<td>{business.structureCode}</td>
											<td>{business.status}</td>
											<td>{business.artistCount}</td>
											<td>{business.venueCount}</td>
											<td>User {business.createdByUserId}</td>
											<td><Link href={`/portal/business/${business.businessEntityId}`} className="btn btn-ghost btn-xs">Open</Link></td>
										</tr>
									))}
								</tbody>
							</table>
							{nextCursor && (
								<div><button type="button" className="btn btn-outline btn-sm" disabled={isLoading} onClick={() => load({ reset: false })}>Load more</button></div>
							)}
						</div>
					</section>
				)}
			</div>
		</div>
	)
}

export async function getServerSideProps(context) {
	const session = await getServerSession(context.req, context.res, authOptions)

	if (!session?.user) {
		return { redirect: { destination: `/api/auth/signin?callbackUrl=${encodeURIComponent("/portal/staff/businesses")}`, permanent: false } }
	}

	if (!isStaff(session) && !isAdmin(session)) {
		return { notFound: true }
	}

	return { props: {} }
}
