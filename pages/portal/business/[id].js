import { getServerSession } from "next-auth/next"
import Link from "next/link"
import TagSEO from "@/components/TagSEO"
import BusinessForm from "@/components/portal/BusinessForm"
import BusinessPeoplePanel from "@/components/portal/BusinessPeoplePanel"
import { authOptions } from "@/pages/api/auth/[...nextauth]"
import serverFetch from "@/libs/serverFetch"
import { fetchJsonWithSession } from "@/utils/venue-form"
import { ownersFromPeople } from "@/utils/business-form"

// Serves both /portal/business/new (business is null) and /portal/business/<id>.
export default function BusinessEditPage({ business, profiles, links, paymentOptions, owners }) {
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
							<BusinessForm profiles={profiles} business={business} paymentOptions={paymentOptions} owners={owners} />
						)}
					</div>
				</section>
				{business && (
					<section className="card bg-base-100 shadow-lg border border-base-300 mt-6">
						<div className="card-body gap-2">
							<h2 className="text-2xl font-bold text-primary">Artists and venues</h2>
							<p className="text-sm text-base-content/75">
								Link or unlink from the artist&apos;s or venue&apos;s own portal page, where you can choose among your businesses.
							</p>
							{links.artists.length === 0 && links.venues.length === 0 && <p className="text-base-content/70">Nothing linked yet.</p>}
							<ul className="space-y-1">
								{links.artists.map((artist) => (
									<li key={`artist-${artist.artistId}`}>
										Artist: <Link className="link link-primary" href={`/portal/artist/${artist.path}`}>{artist.title}</Link>
									</li>
								))}
								{links.venues.map((venue) => (
									<li key={`venue-${venue.venueId}`}>Venue: {venue.name}</li>
								))}
							</ul>
						</div>
					</section>
				)}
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
	const loadedOptions = await fetchJsonWithSession({ req: context.req, path: "/Business/payment-options", fetchApi: serverFetch })
	const paymentOptions = {
		payeeTypes: loadedOptions?.payeeTypes ?? [],
		paymentMethods: loadedOptions?.paymentMethods ?? [],
		currencies: loadedOptions?.currencies ?? [],
	}
	let business = null
	let owners = []
	let links = { artists: [], venues: [] }
	if (!isNew) {
		business = await fetchJsonWithSession({ req: context.req, path: `/Business/${id}`, fetchApi: serverFetch })
		if (!business) return { notFound: true }
		const loadedLinks = await fetchJsonWithSession({ req: context.req, path: `/Business/${id}/links`, fetchApi: serverFetch })
		if (loadedLinks) links = { artists: loadedLinks.artists ?? [], venues: loadedLinks.venues ?? [] }
		const people = await fetchJsonWithSession({ req: context.req, path: `/Business/${id}/people`, fetchApi: serverFetch })
		owners = ownersFromPeople(people?.people)
	}

	return { props: { business, links, owners, paymentOptions, profiles: Array.isArray(profiles) ? profiles : [] } }
}
