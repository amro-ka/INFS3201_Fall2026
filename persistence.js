import { MongoClient, ObjectId } from 'mongodb'
import fs from 'fs/promises'
import path from 'path'

const DATABASE_NAME = 'infs3201_fall2026'

// Folder on the server's drive where generated PDF invoices are saved.
const INVOICE_FOLDER = 'invoices'

// Folder on the server's drive where customers' pickup location photos are
// saved.  It is not inside the public folder, so the photos can only be
// reached through the routes that check the user's login.
const PHOTO_FOLDER = 'photos'

// MongoDB connection string (MONGODB_URI in .env, also in env-sample and .env.example):
// mongodb+srv://infs3201:gHMiE9FGhBnwhWAv@cluster0.haopa5l.mongodb.net/

// Cached MongoDB connection, created on first use and reused for every request.
let client = null

/**
 * Get the application database, connecting to MongoDB the first time it is needed.
 * The connection string is read from the MONGODB_URI value in the .env file.
 * @returns The MongoDB Db object for the application database
 */
async function getDatabase() {
    if (!client) {
        client = new MongoClient(process.env.MONGODB_URI)
        await client.connect()
    }
    return client.db(DATABASE_NAME)
}

/**
 * Convert an id received from a higher layer into a MongoDB ObjectId.  Ids typed into a URL
 * may be anything, so only a 24 character hex string (or an existing ObjectId) is accepted.
 * @param {*} id The id as a string or ObjectId
 * @returns The ObjectId, or null if the value is not a valid id
 */
function toObjectId(id) {
    if (id instanceof ObjectId) {
        return id
    }
    if (typeof id === 'string' && /^[0-9a-fA-F]{24}$/.test(id)) {
        return new ObjectId(id)
    }
    return null
}

/**
 * Get all services
 * @returns A list of Objects
 */
export async function getServices() {
    let db = await getDatabase()
    return await db.collection('services').find().toArray()
}

/**
 * Get details about a single service
 * @param {*} sid The service's _id
 * @returns A JavaScript object about the service or null is the service does not exist.
 */
export async function getService(sid) {
    let id = toObjectId(sid)
    if (!id) {
        return null
    }
    let db = await getDatabase()
    return await db.collection('services').findOne({ _id: id })
}

/**
 * Get information about a single customer
 * @param {*} cid The customer's _id
 * @returns A JavaScript object representing the customer or null if the customer does not exist
 */
export async function getCustomerInformation(cid) {
    let id = toObjectId(cid)
    if (!id) {
        return null
    }
    let db = await getDatabase()
    return await db.collection('customers').findOne({ _id: id })
}

/**
 * Find a single customer using their phone number.
 * @param {*} phone The phone number exactly as stored, for example "5512-4837"
 * @returns A JavaScript object representing the customer or null if no customer has that phone number
 */
export async function getCustomerByPhone(phone) {
    let db = await getDatabase()
    return await db.collection('customers').findOne({ phone: phone })
}

/**
 * Find a single customer using their email address.
 * @param {*} email The email address
 * @returns The customer object or null if no customer has that email address
 */
export async function getCustomerByEmail(email) {
    let db = await getDatabase()
    return await db.collection('customers').findOne({ email: email })
}

/**
 * Find a single shop staff user using their email address.
 * @param {*} email The email address
 * @returns The staff user object ({_id, email, password}) or null if there is no such staff user
 */
export async function getStaffByEmail(email) {
    let db = await getDatabase()
    return await db.collection('staff_users').findOne({ email: email })
}

/**
 * Store a new session.
 * @param {*} session The session object ({sessionKey, expiry, data})
 */
export async function createSession(session) {
    let db = await getDatabase()
    await db.collection('sessions').insertOne(session)
}

/**
 * Get a session using its session key.
 * @param {*} sessionKey The random key stored in the browser cookie
 * @returns The session object or null if there is no session with that key
 */
export async function getSession(sessionKey) {
    let db = await getDatabase()
    return await db.collection('sessions').findOne({ sessionKey: sessionKey })
}

/**
 * Change when a session expires.
 * @param {*} sessionKey The session key
 * @param {*} expiry The new expiry Date
 */
export async function updateSessionExpiry(sessionKey, expiry) {
    let db = await getDatabase()
    await db.collection('sessions').updateOne({ sessionKey: sessionKey }, { $set: { expiry: expiry } })
}

/**
 * Delete a session, for example when the user logs out or the session has expired.
 * @param {*} sessionKey The session key
 */
export async function deleteSession(sessionKey) {
    let db = await getDatabase()
    await db.collection('sessions').deleteOne({ sessionKey: sessionKey })
}

/**
 * Get information about several customers at once.
 * @param {*} cidList A list of customer _id values
 * @returns A list of customer objects for the ids that exist
 */
export async function getCustomersByIds(cidList) {
    let ids = []
    for (let cid of cidList) {
        let id = toObjectId(cid)
        if (id) {
            ids.push(id)
        }
    }
    let db = await getDatabase()
    return await db.collection('customers').find({ _id: { $in: ids } }).toArray()
}

/**
 * Get all orders in the system, oldest first.
 * @returns A list of order objects
 */
export async function getAllOrders() {
    let db = await getDatabase()
    return await db.collection('orders').find().sort({ _id: 1 }).toArray()
}

/**
 * Get the orders for a given customer.
 * @param {*} cid The customer's _id
 * @returns A list of order objects for the customer or an empty list if there are none
 * or the customer could not be found.
 */
export async function getCustomerOrders(cid) {
    let id = toObjectId(cid)
    if (!id) {
        return []
    }
    let db = await getDatabase()
    return await db.collection('orders').find({ customerId: id }).sort({ _id: 1 }).toArray()
}

/**
 * Get details about a single order given its _id
 * @param {*} oid The order's _id
 * @returns A JavaScript object for the order or null if the order was not found.
 */
export async function getOrderDetails(oid) {
    let id = toObjectId(oid)
    if (!id) {
        return null
    }
    let db = await getDatabase()
    return await db.collection('orders').findOne({ _id: id })
}

/**
 * Change the status of a single order.
 * @param {*} oid The _id of the order to update
 * @param {*} newStatus The new status value
 * @returns true if an order was updated, false if the order was not found
 */
export async function updateOrderStatus(oid, newStatus) {
    let id = toObjectId(oid)
    if (!id) {
        return false
    }
    let db = await getDatabase()
    let result = await db.collection('orders').updateOne(
        { _id: id },
        { $set: { status: newStatus } }
    )
    return result.matchedCount === 1
}

/**
 * Insert a new order.  MongoDB assigns its _id.
 * @param {*} details The order object; customerId and each item's serviceId must be _id values
 * @returns The order object including its new _id
 */
export async function createOrder(details) {
    let db = await getDatabase()
    let order = { ...details, customerId: toObjectId(details.customerId) }
    order.items = []
    for (let item of details.items) {
        order.items.push({ ...item, serviceId: toObjectId(item.serviceId) })
    }
    let result = await db.collection('orders').insertOne(order)
    order._id = result.insertedId
    return order
}

/**
 * Save a generated PDF invoice to the invoices folder on the server's drive.
 * The folder is created the first time an invoice is saved.
 * @param {*} fileName The name of the PDF file, for example
 * "invoice-<order _id>.pdf"
 * @param {*} pdfBytes The bytes of the PDF file
 * @returns The path of the saved file
 */
export async function saveInvoiceFile(fileName, pdfBytes) {
    await fs.mkdir(INVOICE_FOLDER, { recursive: true })
    let filePath = path.join(INVOICE_FOLDER, path.basename(fileName))
    await fs.writeFile(filePath, pdfBytes)
    return filePath
}

/**
 * Remember the file name of a customer's pickup location photo.
 * @param {*} cid The customer's _id
 * @param {*} fileName The name of the photo file in the photos folder
 * @returns true if the customer was updated, false if the customer was not
 * found
 */
export async function updateCustomerPhoto(cid, fileName) {
    let id = toObjectId(cid)
    if (!id) {
        return false
    }
    let db = await getDatabase()
    let result = await db.collection('customers').updateOne(
        { _id: id },
        { $set: { pickupPhoto: fileName } }
    )
    return result.matchedCount === 1
}

/**
 * Save a pickup location photo in the photos folder.  Only the base name of
 * the file is used so a file can never be written outside the folder.
 * @param {*} fileName The server generated name of the photo file
 * @param {*} data The bytes of the photo
 */
export async function savePhotoFile(fileName, data) {
    await fs.mkdir(PHOTO_FOLDER, { recursive: true })
    let filePath = path.join(PHOTO_FOLDER, path.basename(fileName))
    await fs.writeFile(filePath, data)
}

/**
 * Read a pickup location photo from the photos folder.
 * @param {*} fileName The name of the photo file
 * @returns The bytes of the photo as a Buffer, or null if the file does not
 * exist
 */
export async function readPhotoFile(fileName) {
    let filePath = path.join(PHOTO_FOLDER, path.basename(fileName))
    try {
        return await fs.readFile(filePath)
    }
    catch (error) {
        if (error.code === 'ENOENT') {
            return null
        }
        throw error
    }
}

/**
 * Delete a pickup location photo from the photos folder.  Nothing happens if
 * the file has already been removed.
 * @param {*} fileName The name of the photo file
 */
export async function deletePhotoFile(fileName) {
    let filePath = path.join(PHOTO_FOLDER, path.basename(fileName))
    try {
        await fs.unlink(filePath)
    }
    catch (error) {
        if (error.code !== 'ENOENT') {
            throw error
        }
    }
}
