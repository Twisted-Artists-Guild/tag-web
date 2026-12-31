import Link from "next/link"
import { useCallback, useState } from "react"
import { getServerSession } from "next-auth/next"
import TagSEO from "@/components/TagSEO"
import UserContextNav from "@/components/portal/UserContextNav"
import FriendList from "@/components/friends/FriendList"
import { authOptions } from "@/pages/api/auth/[...nextauth]"
import { friendName, friendRequest, friendsErrorMessage } from "@/utils/friends"

const INCOMING_ACTIONS = [
	{ action: "accept", label: "Accept", primary: true, done: "Friend request accepted." },
	{ action: "reject", label: "Decline", done: "Friend request declined." },
]
const OUTGOING_ACTIONS = [{ action: "cancel", label: "Cancel request", done: "Friend request cancelled." }]
const FRIEND_ACTIONS = [{ action: "remove", label: "Remove friend", confirm: true, done: "Friend removed." }]

export default function UserFriendsPage() {
	const [reloadKey, setReloadKey] = useState(0)
	const [busyUserId, setBusyUserId] = useState(null)
	const [message, setMessage] = useState("")
	const [notice, setNotice] = useState("")
	const [incomingTotal, setIncomingTotal] = useState(0)

	const pageMetaData = {
		title: "Friends",
		description: "Your friends and friend requests.",
		keywords: "friends, requests, portal",
		robots: "no-index, no-follow",
		og: { title: "Friends", description: "Your friends and friend requests." },
	}

	const handleAction = useCallback(async (action, item) => {
		if (action.confirm && !window.confirm(`Remove ${friendName(item)} from your friends?`)) return
		setMessage("")
		setNotice("")
		setBusyUserId(item.userId)
		try {
			const { url, options } = friendRequest(action.action, item.userId)
			const response = await fetch(url, options)
			if (!response.ok) throw new Error(friendsErrorMessage(response.status, await response.text().catch(() => "")))
			setNotice(action.done)
			setReloadKey((current) => current + 1)
		} catch (error) {
			setMessage(error.message || friendsErrorMessage(0, ""))
		} finally {
			setBusyUserId(null)
		}
	}, [])

	return (
		<div className="min-h-screen bg-base-200 p-4 md:p-8">
			<TagSEO metadataProp={pageMetaData} canonicalSlug="portal/user/friends" />
			<UserContextNav />
			<div className="mx-auto max-w-4xl space-y-6">
				<section className="card bg-base-100 shadow-lg border border-base-300">
					<div className="card-body gap-3">
						<p className="text-xs uppercase tracking-widest text-base-content/50">Member portal</p>
						<h1 className="text-3xl font-bold text-primary">
							Friends {incomingTotal > 0 ? <span className="badge badge-primary align-middle" aria-label={`${incomingTotal} pending requests`}>{incomingTotal} new</span> : null}
						</h1>
						<p className="text-base-content/75">
							Accept or decline requests, see the requests you sent, and manage your friends. To add someone, open their profile and choose Add friend.
						</p>
						<div><Link href="/portal/user" className="btn btn-sm btn-outline">User Dashboard</Link></div>
					</div>
				</section>

				{message && <div role="alert" className="alert alert-error">{message}</div>}
				{notice && <div role="status" className="alert alert-success">{notice}</div>}

				<FriendList
					kind="incoming"
					title="Requests for you"
					emptyText="No friend requests are waiting for you."
					actions={INCOMING_ACTIONS}
					onAction={handleAction}
					reloadKey={reloadKey}
					onTotal={setIncomingTotal}
					busyUserId={busyUserId}
				/>
				<FriendList
					kind="outgoing"
					title="Requests you sent"
					emptyText="You have no requests waiting for an answer."
					actions={OUTGOING_ACTIONS}
					onAction={handleAction}
					reloadKey={reloadKey}
					busyUserId={busyUserId}
				/>
				<FriendList
					kind="friends"
					title="Your friends"
					emptyText="You have no friends yet. Open a member's profile and choose Add friend."
					actions={FRIEND_ACTIONS}
					onAction={handleAction}
					reloadKey={reloadKey}
					busyUserId={busyUserId}
				/>
			</div>
		</div>
	)
}

export async function getServerSideProps(context) {
	const session = await getServerSession(context.req, context.res, authOptions)

	if (!session?.user) {
		return { redirect: { destination: `/api/auth/signin?callbackUrl=${encodeURIComponent("/portal/user/friends")}`, permanent: false } }
	}

	return { props: {} }
}
