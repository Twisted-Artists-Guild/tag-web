/* This file is part of the Twisted Artists Guild project.

 Copyright (C) 2025 Twisted Artists Guild

 Licensed under the GNU General Public License v3.0
 (https://www.gnu.org/licenses/gpl-3.0.en.html).

 This software comes with NO WARRANTY; see the license for details.

 Open source · low-profit · human-first*/

import { BlobServiceClient } from "@azure/storage-blob"
import serverFetch from "@/libs/serverFetch"
import { authorizeVenueMediaChange, getVenueMediaTarget, isAllowedVenueImageName } from "@/utils/venue-media"
import { authorizeNewsMediaChange, getNewsMediaTarget } from "@/utils/news-workflow"

export default async function handler(req, res) {
	if (req.method !== "POST") {
		return res.status(405).json({ error: "Method not allowed" })
	}

	const { container, oldName, newName } = req.body

	if (!container || !oldName || !newName) {
		return res.status(400).json({ error: "Missing container, oldName, or newName" })
	}

	if (oldName === newName) {
		return res.status(400).json({ error: "New name must be different from old name" })
	}

	// Validate filename doesn't have path traversal or illegal chars
	if (newName.includes("..") || newName.includes("\\") || !newName.trim()) {
		return res.status(400).json({ error: "Invalid file name" })
	}

	// Moving a file into or out of a venue's folder is changing that venue's media: only its owners and staff may.
	const authorization = await authorizeVenueMediaChange({ req, blobNames: [oldName, newName], container, fetchApi: serverFetch })
	if (!authorization.ok) {
		return res.status(authorization.status).json({ error: authorization.error })
	}
	const newsAuthorization = await authorizeNewsMediaChange({ req, blobNames: [oldName, newName], container, fetchApi: serverFetch })
	if (!newsAuthorization.ok) return res.status(newsAuthorization.status).json({ error: newsAuthorization.error })

	if ((getVenueMediaTarget(newName, container) || getNewsMediaTarget(newName, container)) && !isAllowedVenueImageName(newName)) {
		return res.status(400).json({ error: "Only JPG, PNG, GIF and WebP images can be kept in a venue's media folders." })
	}

	const connectionString = process.env.AZURE_STORAGE_CONNECTION_STRING
	if (!connectionString) {
		return res.status(500).json({ error: "Azure Storage Connection String is missing" })
	}

	try {
		const blobServiceClient = BlobServiceClient.fromConnectionString(connectionString)
		const containerClient = blobServiceClient.getContainerClient(container)

		const oldBlobClient = containerClient.getBlockBlobClient(oldName)
		const newBlobClient = containerClient.getBlockBlobClient(newName)

		// Check if old blob exists
		if (!(await oldBlobClient.exists())) {
			return res.status(404).json({ error: "Source blob not found" })
		}

		// Check if new blob already exists
		if (await newBlobClient.exists()) {
			return res.status(409).json({ error: "Destination blob already exists" })
		}

		// Copy blob from old to new
		await newBlobClient.beginCopyFromURL(oldBlobClient.url)

		// Wait for copy to complete
		let copyStatus = "pending"
		let attempts = 0
		while (copyStatus === "pending" && attempts < 30) {
			await new Promise((r) => setTimeout(r, 100))
			const props = await newBlobClient.getProperties()
			copyStatus = props.copyStatus
			attempts++
		}

		if (copyStatus !== "success") {
			return res.status(500).json({ error: "Copy operation failed" })
		}

		if (getNewsMediaTarget(oldName, container) || getNewsMediaTarget(newName, container)) {
			const headers = {
				cookie: req.headers.cookie || "",
				...(req.headers.authorization ? { Authorization: req.headers.authorization } : {}),
			}
			const pictureResponse = await serverFetch(`/picture/by-url?url=${encodeURIComponent(oldBlobClient.url)}`, { headers })
			if (!pictureResponse.ok && pictureResponse.status !== 404) {
				throw new Error(`Unable to resolve the news picture being moved (${pictureResponse.status}).`)
			}
			if (pictureResponse.ok) {
				const picture = await pictureResponse.json()
				const updateResponse = await serverFetch(`/picture/${picture.pictureID}`, {
					method: "PUT",
					headers: { ...headers, "Content-Type": "application/json" },
					body: JSON.stringify({
						...picture, url: newBlobClient.url, normalizedURL: newBlobClient.url.toLowerCase(),
						path: newName.slice(0, newName.lastIndexOf("/") + 1), updated: new Date().toISOString(),
					}),
				})
				if (!updateResponse.ok) throw new Error(`Unable to update the moved news picture (${updateResponse.status}).`)
			}
		}

		// Delete old blob
		await oldBlobClient.delete()

		return res.status(200).json({
			success: true,
			message: "File renamed successfully",
			newUrl: newBlobClient.url,
		})
	} catch (error) {
		console.error("Error renaming blob:", error.message)
		return res.status(500).json({ error: "Error renaming file" })
	}
}
