import { getServerSession } from "next-auth/next"
import TagSEO from "@/components/TagSEO"
import BusinessForm from "@/components/portal/BusinessForm"
import BusinessPeoplePanel from "@/components/portal/BusinessPeoplePanel"
import { authOptions } from "@/pages/api/auth/[...nextauth]"
import serverFetch from "@/libs/serverFetch"
import { fetchJsonWithSession } from "@/utils/venue-form"

// Serves both /portal/business/new (business is null) and /portal/business/<id>.
export default function BusinessEditPage({ business, profiles }) {
	const title = business ? "Edit Business" : "Add a Business"
	const pageMetaData = {
		title,
		description: "Business details, structure and tax information.",
		keywords: "business, portal",
		robots: "no-index, no-follow",
		og: { title, description: "Business details." },
	}

	return (
		<div className="min-h-screen bg-base-200 p-4 md:p-8">
			<TagSEO metadataProp={pageMetaData} canonicalSlug="portal/business" />
			<div className="mx-auto max-w-3xl">
				<section className="card bg-base-100 shadow-lg border border-base-300">
					<div className="card-body gap-4">
						<h1 className="text-3xl font-bold text-primary">{title}</h1>
						{profiles.length === 0 ? (
							<div role="alert" className="alert alert-warning">Business profiles could not be loaded. Please try again later.</div>
						) : (
							<BusinessForm profiles={profiles} business={business} />
						)}
					</div>
				</section>
				{business && (
					<section className="card bg-base-100 shadow-lg border border-base-300 mt-6">
						<div className="card-body">
							<BusinessPeoplePanel businessId={business.businessEntityID} />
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
		return { redirect: { destination: `/api/auth/signin?callbackUrl=${encodeURIComponent(context.resolvedUrl || "/portal/business")}`, permanent: false } }
	}

	const rawId = String(context.params?.id || "")
	const isNew = rawId === "new"
	const id = Number(rawId)
	if (!isNew && (!Number.isInteger(id) || id <= 0)) return { notFound: true }

	const profiles = await fetchJsonWithSession({ req: context.req, path: "/Business/profiles", fetchApi: serverFetch })
	let business = null
	if (!isNew) {
		business = await fetchJsonWithSession({ req: context.req, path: `/Business/${id}`, fetchApi: serverFetch })
		if (!business) return { notFound: true }
	}

	return { props: { business, profiles: Array.isArray(profiles) ? profiles : [] } }
}
