import crypto from 'crypto'
import * as persistence from './persistence.js'
import * as invoicePdf from './invoice.js'
import * as mailer from './mailer.js'

// The order statuses in the only sequence an order is allowed to move through.
const statusList = ['Received', 'Washing', 'Ready', 'Delivered']

// How long a session lasts after the user's most recent request (sliding window).
const SESSION_LENGTH_MS = 10 * 60 * 1000

/**
 * Check an email address and password against the customers and then the shop staff users.
 * @param {*} email The email address typed on the login form
 * @param {*} password The password typed on the login form
 * @returns {userType, userId, email, name} where userType is "customer" or "staff", or null if
 * the email address and password do not match any user
 */
export async function login(email, password) {
    let customer = await persistence.getCustomerByEmail(email)
    if (customer && customer.password === password) {
        return { userType: 'customer', userId: String(customer._id), email: customer.email, name: customer.name }
    }
    let staff = await persistence.getStaffByEmail(email)
    if (staff && staff.password === password) {
        return { userType: 'staff', userId: String(staff._id), email: staff.email, name: staff.email }
    }
    return null
}

/**
 * Start a new session for a logged in user.  The session lasts 10 minutes and is extended
 * every time it is used (see getSession).
 * @param {*} data The user information returned by login()
 * @returns {sessionKey, expiry} The random key to store in the browser cookie and when it expires
 */
export async function startSession(data) {
    let session = {
        sessionKey: crypto.randomUUID(),
        expiry: new Date(Date.now() + SESSION_LENGTH_MS),
        data: data
    }
    await persistence.createSession(session)
    return { sessionKey: session.sessionKey, expiry: session.expiry }
}

/**
 * Get the user information for a session and slide its expiry to 10 minutes from now.
 * An expired session is deleted.
 * @param {*} sessionKey The session key from the browser cookie
 * @returns {data, expiry} where data is the user information stored with the session
 * ({userType, userId, email, name}) and expiry is the new expiry Date, or null if the
 * session does not exist or has expired
 */
export async function getSession(sessionKey) {
    if (typeof sessionKey !== 'string' || sessionKey === '') {
        return null
    }
    let session = await persistence.getSession(sessionKey)
    if (!session) {
        return null
    }
    if (session.expiry < new Date()) {
        await persistence.deleteSession(sessionKey)
        return null
    }
    let expiry = new Date(Date.now() + SESSION_LENGTH_MS)
    await persistence.updateSessionExpiry(sessionKey, expiry)
    return { data: session.data, expiry: expiry }
}

/**
 * End a session when the user logs out.
 * @param {*} sessionKey The session key from the browser cookie
 */
export async function endSession(sessionKey) {
    if (typeof sessionKey !== 'string' || sessionKey === '') {
        return
    }
    await persistence.deleteSession(sessionKey)
}

/**
 * Get every possible order status in order.
 * @returns A list of status names
 */
export function getStatusList() {
    return statusList
}


/**
 * Get all services
 * @returns A list of Objects
 */
export async function getServices() {
    return await persistence.getServices()
}

/**
 * Get details about a single service.
 * @param {*} serviceId The service's _id
 * @returns The service object or null if the service does not exist
 */
export async function getService(serviceId) {
    return await persistence.getService(serviceId)
}

/**
 * Get a customer along with a summary of each of their orders.
 * @param {*} cid The customer ID
 * @returns The customer object with an orders list, or null if the customer does not exist
 */
export async function getCustomerInformation(cid) {
    let customer = await persistence.getCustomerInformation(cid)
    if (!customer) {
        return null
    }
    return await addOrderSummaries(customer)
}

/**
 * Find a customer by phone number along with a summary of each of their orders.
 * @param {*} phone The customer's phone number
 * @returns The customer object with an orders list, or null if no customer has that phone number
 */
export async function getCustomerByPhone(phone) {
    let customer = await persistence.getCustomerByPhone(phone)
    if (!customer) {
        return null
    }
    return await addOrderSummaries(customer)
}

/**
 * Attach a summary (order, date, status, total) of each of the customer's orders.
 * @param {*} customer The customer object read from the database
 * @returns The same customer object with an orders list added
 */
async function addOrderSummaries(customer) {
    let orders = await persistence.getCustomerOrders(customer._id)
    let summaries = []
    for (let ord of orders) {
        summaries.push({
            order: String(ord._id),
            date: ord.orderDate,
            status: ord.status,
            total: await computeItemsTotal(ord.items)
        })
    }
    customer.orders = summaries
    return customer
}

/**
 * Add up the price of each service multiplied by its quantity.
 * @param {*} items The list of {serviceId, quantity} items in an order
 * @returns The total as a Number
 */
async function computeItemsTotal(items) {
    let total = 0
    for (let it of items) {
        let service = await getService(it.serviceId)
        if (service) {
            total += service.price * it.quantity
        }
    }
    return total
}

/**
 * Get a single order.
 * @param {*} oid The order's _id as a string
 * @returns The order object with its _id converted to a string, or null if it does not exist
 */
export async function getOrderDetails(oid) {
    let order = await persistence.getOrderDetails(oid)
    if (!order) {
        return null
    }
    order._id = String(order._id)
    return order
}

/**
 * Get every order in the system along with the name of the customer who placed it.
 * @returns A list of {orderId, customer, orderDate, status} objects where orderId is the
 * order's _id as a string
 */
export async function getAllOrders() {
    let orders = await persistence.getAllOrders()
    let customerIds = []
    for (let ord of orders) {
        if (!ord.customerId) {
            continue
        }
        let alreadyListed = false
        for (let id of customerIds) {
            if (String(id) === String(ord.customerId)) {
                alreadyListed = true
            }
        }
        if (!alreadyListed) {
            customerIds.push(ord.customerId)
        }
    }
    let customers = await persistence.getCustomersByIds(customerIds)
    let names = {}
    for (let c of customers) {
        names[String(c._id)] = c.name
    }

    let result = []
    for (let ord of orders) {
        result.push({
            orderId: String(ord._id),
            customer: names[String(ord.customerId)] || 'Unknown customer',
            orderDate: ord.orderDate,
            status: ord.status
        })
    }
    return result
}


/**
 * Attempt to update the order status to a new status level following the
 * ordering rules.  The new status is saved if the change is allowed.  When
 * an order changes from Washing to Ready, the PDF invoice is generated and
 * emailed to the customer.  If the email cannot be sent the status change is
 * still kept and the problem is logged.
 * @param {*} oid The order's _id as a string
 * @param {*} newStatus The new state that we would like to switch to.
 * @returns true if the operation is successful, false otherwise
 */
export async function updateOrderStatus(oid, newStatus) {
    let order = await persistence.getOrderDetails(oid)
    if (!order) {
        return false
    }
    let currentPos = statusList.indexOf(order.status)
    let newPos = statusList.indexOf(newStatus)
    if (newPos === -1 || newPos <= currentPos) {
        return false
    }
    await persistence.updateOrderStatus(oid, newStatus)
    if (order.status === 'Washing' && newStatus === 'Ready') {
        try {
            let previewUrl = await sendInvoiceEmail(oid)
            console.log(`Invoice email sent for order ${oid}: ${previewUrl}`)
        }
        catch (error) {
            console.error(`The invoice email for order ${oid} could not ` +
                'be sent:', error)
        }
    }
    return true
}

/**
 * Add up an order's services, apply the minimum charge and add delivery.
 * @param {*} orderItems The list of {serviceId, quantity} items in an order
 * @returns The total as a Number
 */
async function computeOrderTotal(orderItems) {
    let total = 0
    for (let item of orderItems) {
        let service = await getService(item.serviceId)
        if (service) {
            total += service.price * item.quantity
        }
    }
    if (total < 25) {
        total = 25
    }

    let delivery = 10
    if (total > 50) {
        delivery = 0
    }
    total += delivery
    return total
}

/**
 * Create a new order for a customer and save it to the database.
 * @param {*} customerId The customer's _id
 * @param {*} orderItems The list of items in the order
 * @returns The saved order object, or null if the customer does not exist
 */
export async function createNewOrder(customerId, orderItems) {
    let customer = await getCustomerInformation(customerId)
    if (!customer) {
        return null
    }

    let totals = await computeSubTotals(orderItems)
    let today = new Date()
    let orderDate = today.toISOString().substring(0, 10)

    let order = {
        customerId: customerId,
        orderDate: orderDate,
        status: 'Received',
        items: orderItems,
        total: totals.total
    }
    return await persistence.createOrder(order)
}

/**
 * Work out the subtotal, minimum charge adjustment, delivery charge and
 * total for a list of priced items.  The minimum charge, free delivery
 * threshold and delivery fee come from the .env file.
 * @param {*} items The list of {quantity, price} items
 * @returns {subTotal, minOrderAdjustment, deliveryCharge, total}
 */
function computeSubTotals(items) {
    let minimumCharge = Number(process.env.MINIMUM_ORDER_CHARGE) || 0
    let freeDeliveryThreshold = Number(process.env.FREE_DELIVERY_THRESHOLD) || 0
    let deliveryFee = Number(process.env.DELIVERY_CHARGE) || 0
    let subTotal = 0
    for (let it of items) {
        subTotal += it.quantity * it.price
    }
    let minOrderAdjustment = 0
    if (subTotal < minimumCharge) {
        minOrderAdjustment = minimumCharge - subTotal
    }
    let deliveryCharge = deliveryFee
    if (subTotal > freeDeliveryThreshold) {
        deliveryCharge = 0
    }
    let total = subTotal + minOrderAdjustment + deliveryCharge

    return {
        subTotal,
        minOrderAdjustment,
        deliveryCharge,
        total
    }
}

/**
 * Collect everything needed for an order's invoice: the customer, each
 * service with its quantity and price, and the totals.
 * @param {*} orderId The order's _id as a string
 * @returns The invoice information, or null if the order or its customer
 * does not exist
 */
export async function generateInvoice(orderId) {
    let orderDetails = await persistence.getOrderDetails(orderId)
    if (!orderDetails) {
        return null
    }
    let customerDetails = await persistence.getCustomerInformation(
        orderDetails.customerId)
    if (!customerDetails) {
        return null
    }
    let serviceItems = []
    for (let it of orderDetails.items) {
        let service = await getService(it.serviceId)
        if (!service) {
            continue
        }
        serviceItems.push({
            service: service.name,
            quantity: it.quantity,
            unit: service.unit,
            price: service.price,
            lineTotal: it.quantity * service.price
        })
    }
    let totals = computeSubTotals(serviceItems)
    return {
        order: String(orderDetails._id),
        date: orderDetails.orderDate,
        status: orderDetails.status,
        customer: {
            name: customerDetails.name,
            email: customerDetails.email,
            phone: customerDetails.phone,
            address: `Building ${customerDetails.building}, ` +
                `Street ${customerDetails.street}, ` +
                `Zone ${customerDetails.zone}, ${customerDetails.area}`
        },
        serviceItems: serviceItems,
        subTotal: totals.subTotal,
        minimumAdjustment: totals.minOrderAdjustment,
        delivery: totals.deliveryCharge,
        total: totals.total
    }
}

/**
 * Generate the PDF invoice for an order and save it in the invoices folder.
 * @param {*} orderId The order's _id as a string
 * @returns {fileName, pdfBytes, invoice} for the saved invoice, or null if
 * the order does not exist
 */
export async function createInvoice(orderId) {
    let invoice = await generateInvoice(orderId)
    if (!invoice) {
        return null
    }
    let pdfBytes = await invoicePdf.createInvoicePdf(invoice)
    let fileName = `invoice-${invoice.order}.pdf`
    await persistence.saveInvoiceFile(fileName, pdfBytes)
    return { fileName: fileName, pdfBytes: pdfBytes, invoice: invoice }
}

/**
 * Generate an order's PDF invoice and email it to the customer as an
 * attachment, telling them their laundry is ready.
 * @param {*} orderId The order's _id as a string
 * @returns The Ethereal URL where the sent email can be viewed (null when
 * the SMTP server is not Ethereal)
 */
export async function sendInvoiceEmail(orderId) {
    let created = await createInvoice(orderId)
    if (!created) {
        throw new Error(`Order ${orderId} or its customer does not exist`)
    }
    let invoice = created.invoice
    let subject = `Your laundry order ${invoice.order} is ready`
    let text = `Dear ${invoice.customer.name},\n\n` +
        `Your laundry for order ${invoice.order} is ready for collection ` +
        'or delivery.\n' +
        `The total amount payable is ${invoice.total} QAR.\n` +
        'Your invoice is attached to this email.\n\n' +
        'Thank you,\nLaundry Order Management'
    let html = `<p>Dear ${invoice.customer.name},</p>` +
        `<p>Your laundry for order <b>${invoice.order}</b> is ready for ` +
        'collection or delivery.</p>' +
        `<p>The total amount payable is <b>${invoice.total} QAR</b>. ` +
        'Your invoice is attached to this email.</p>' +
        '<p>Thank you,<br>Laundry Order Management</p>'
    let attachments = [{
        filename: created.fileName,
        content: Buffer.from(created.pdfBytes),
        contentType: 'application/pdf'
    }]
    return await mailer.sendEmail(invoice.customer.email, subject, text,
        html, attachments)
}
