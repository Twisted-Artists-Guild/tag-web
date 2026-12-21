import Link from "next/link"
import { useEffect, useState } from "react"
import { getServerSession } from "next-auth/next"
import TagSEO from "@/components/TagSEO"
import StaffContextNav from "@/components/portal/StaffContextNav"
import { authOptions } from "@/pages/api/auth/[...nextauth]"
import { isAdmin, isStaff } from "@/utils/authHelpers"
import { memberLabel, memberSearchUrl } from "@/utils/business-people"
import { moderatorLabel, moderatorUrl, moderatorsErrorMessage, MODERATORS_API, needsStaffRecord } from "@/utils/moderators"

async function call(url, method = "GET") {
	const response = await fetch(url, { method, cache: "no-store" })
	if (!response.ok) throw new Error(moderatorsErrorMessage(response.status, await response.text()))
	return response.status === 204 ? null : response.json()
}

export default function StaffModeratorsPage() {
	const [moderators, setModerators] = useState(null)
	const [message, setMessage] = useState("")
	const [notice, setNotice] = useState("")
	const [term, setTerm] = useState("")
	const [results, setResults] = useState(null)

	const pageMetaData = {
		title: "Staff Moderators",
		description: "Grant and remove the moderator role.",
		keywords: "staff, moderators, portal",
		robots: "no-index, no-follow",
		og: { title: "Staff Moderators", description: "Grant and remove the moderator role." },
	}

	useEffect(() => {
		let cancelled = false
		call(MODERATORS_API)
			.then((list) => !cancelled && setModerators(list))
			.catch((error) => !cancelled && setMessage(error.message))
		return () => {
			cancelled = true
		}
	}, [])

	const reload = async () => setModerators(await call(MODERATORS_API))

	const change = async (userId, method, done) => {
		setMessage("")
		setNotice("")
		try {
			await call(moderatorUrl(userId), method)
			setNotice(done)
			await reload()
		} catch (error) {
			setMessage(error.message)
		}
	}

	const search = async (event) => {
		event.preventDefault()
		const url = memberSearchUrl(term)
		if (!url) {
			setMessage("Type at least two letters.")
			return
		}
		setMessage("")
		try {
			const found = await call(url)
			setResults(Array.isArray(found) ? found : [])
		} catch (error) {
			setMessage(error.message)
		}
	}

	const currentIds = new Set((moderators ?? []).map((moderator) => moderator.userId))

	return (
		<div className="min-h-screen bg-base-200 p-4 md:p-8">
			<TagSEO metadataProp={pageMetaData} canonicalSlug="portal/staff/moderators" />
			<StaffContextNav />
			<div className="mx-auto max-w-4xl space-y-6">
				<section className="card bg-base-100 shadow-lg border border-base-300">
					<div className="card-body gap-3">
						<p className="text-xs uppercase tracking-widest text-base-content/50">Staff</p>
						<h1 className="text-3xl font-bold text-primary">Moderators</h1>
						<p className="text-base-content/75">
							Moderators can review content reports and take moderation actions. The role can only be granted here, and every change is
							recorded in the audit log. Granting also makes sure the person has an active staff record, which moderation actions need.
						</p>
						<div><Link href="/portal/staff" className="btn btn-sm btn-outline">Staff Portal Home</Link></div>
					</div>
				</section>

				{message && <div role="alert" className="alert alert-error">{message}</div>}
				{notice && <div role="status" className="alert alert-success">{notice}</div>}

				<section className="card bg-base-100 shadow border border-base-300">
					<div className="card-body gap-3">
						<h2 className="text-xl font-semibold">Current moderators</h2>
						{!moderators && !message && <p>Loading…</p>}
						{moderators?.length === 0 && <p className="text-base-content/70">There are no moderators.</p>}
						<ul className="space-y-2">
							{(moderators ?? []).map((moderator) => (
								<li key={moderator.userId} className="flex flex-wrap items-center justify-between gap-2 rounded-box border border-base-300 p-3">
									<span>
										<span className="font-medium">{moderatorLabel(moderator)}</span>
										{needsStaffRecord(moderator) && (
											<span className="badge badge-warning badge-sm ml-2">No active staff record</span>
										)}
									</span>
									<button
										type="button"
										className="btn btn-ghost btn-sm"
										onClick={() => window.confirm(`Remove the moderator role from ${moderatorLabel(moderator)}?`) && change(moderator.userId, "DELETE", "Moderator role removed.")}
									>
										Remove role
									</button>
								</li>
							))}
						</ul>
					</div>
				</section>

				<section className="card bg-base-100 shadow border border-base-300">
					<div className="card-body gap-3">
						<h2 className="text-xl font-semibold">Make someone a moderator</h2>
						<form onSubmit={search} className="flex flex-wrap items-end gap-2">
							<label className="form-control">
								<span className="label-text">Search members by name, username or email</span>
								<input className="input input-bordered input-sm" value={term} maxLength={50} onChange={(event) => setTerm(event.target.value)} />
							</label>
							<button type="submit" className="btn btn-primary btn-sm">Search</button>
						</form>
						{results?.length === 0 && <p className="text-base-content/70">No members found.</p>}
						<ul className="space-y-2">
							{(results ?? []).map((user) => (
								<li key={user.userID} className="flex flex-wrap items-center justify-between gap-2 rounded-box border border-base-300 p-3">
									<span>{memberLabel(user)}</span>
									{currentIds.has(user.userID) ? (
										<span className="badge badge-outline">Already a moderator</span>
									) : (
										<button
											type="button"
											className="btn btn-sm btn-outline"
											onClick={() => window.confirm(`Make ${memberLabel(user)} a moderator?`) && change(user.userID, "PUT", "Moderator role granted.")}
										>
											Make moderator
										</button>
									)}
								</li>
							))}
						</ul>
					</div>
				</section>
			</div>
		</div>
	)
}

export async function getServerSideProps(context) {
	const session = await getServerSession(context.req, context.res, authOptions)

	if (!session?.user) {
		return { redirect: { destination: `/api/auth/signin?callbackUrl=${encodeURIComponent("/portal/staff/moderators")}`, permanent: false } }
	}

	if (!isStaff(session) && !isAdmin(session)) {
		return { notFound: true }
	}

	return { props: {} }
}
