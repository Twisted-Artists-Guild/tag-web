import Link from "next/link"
import { getServerSession } from "next-auth/next"
import TagSEO from "@/components/TagSEO"
import { authOptions } from "@/pages/api/auth/[...nextauth]"
import serverFetch from "@/libs/serverFetch"
import { fetchJsonWithSession } from "@/utils/venue-form"
import { maskTaxId, structureLabel } from "@/utils/business-form"

const NOTICES = { created: "Business created.", updated: "Business updated." }

export default function BusinessPortalIndex({ businesses, profiles, notice }) {
	const pageMetaData = {
		title: "My Businesses",
		description: "Manage the businesses that operate your artists and venues.",
		keywords: "business, portal",
		robots: "no-index, no-follow",
		og: { title: "My Businesses", description: "Manage your businesses." },
	}

	return (
		<div className="min-h-screen bg-base-200 p-4 md:p-8">
			<TagSEO metadataProp={pageMetaData} canonicalSlug="portal/business" />
			<div className="mx-auto max-w-4xl space-y-6">
				<section className="card bg-base-100 shadow-lg border border-base-300">
					<div className="card-body gap-3">
						<h1 className="text-3xl font-bold text-primary">My Businesses</h1>
						<p className="text-base-content/75">
							A business is the legal or financial organization behind your artists and venues. Only you and TAG staff can see its details.
						</p>
						<div className="flex gap-2">
							<Link href="/portal/business/new" className="btn btn-primary btn-sm">Add a business</Link>
							<Link href="/portal" className="btn btn-outline btn-sm">Portal home</Link>
						</div>
					</div>
				</section>

				{notice && <div role="status" className="alert alert-success">{notice}</div>}

				<section className="space-y-3">
					{businesses.length === 0 && <p className="text-base-content/70">You have not added a business yet.</p>}
					{businesses.map((business) => (
						<article key={business.businessEntityID} className="card bg-base-100 shadow border border-base-300">
							<div className="card-body gap-1">
								<div className="flex flex-wrap items-center justify-between gap-2">
									<h2 className="card-title">{business.publicName || business.legalName}</h2>
									<span className="badge badge-outline">{business.status}</span>
								</div>
								<p className="text-sm text-base-content/70">
									{business.legalName} · {structureLabel(profiles, business.country, business.structureCode)} · {business.country}
									{business.stateOrProvince ? `, ${business.stateOrProvince}` : ""}
								</p>
								{business.taxIds.length > 0 && (
									<p className="text-sm">Tax IDs: {business.taxIds.map((taxId) => `${taxId.typeCode} ${maskTaxId(taxId.lastFour)}`).join(", ")}</p>
								)}
								<div className="card-actions justify-end">
									<Link href={`/portal/business/${business.businessEntityID}`} className="btn btn-sm btn-outline">Edit</Link>
								</div>
							</div>
						</article>
					))}
				</section>
			</div>
		</div>
	)
}

export async function getServerSideProps(context) {
	const session = await getServerSession(context.req, context.res, authOptions)
	if (!session?.user) {
		return { redirect: { destination: `/api/auth/signin?callbackUrl=${encodeURIComponent("/portal/business")}`, permanent: false } }
	}

	const [businesses, profiles] = await Promise.all([
		fetchJsonWithSession({ req: context.req, path: "/Business", fetchApi: serverFetch }),
		fetchJsonWithSession({ req: context.req, path: "/Business/profiles", fetchApi: serverFetch }),
	])
	const notice = NOTICES[String(context.query?.notice)] ?? null
	return {
		props: {
			businesses: Array.isArray(businesses) ? businesses : [],
			profiles: Array.isArray(profiles) ? profiles : [],
			notice,
		},
	}
}
