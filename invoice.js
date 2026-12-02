import { PDFDocument, StandardFonts, rgb } from 'pdf-lib'

// A4 page size in PDF points and the left/right page margins.
const PAGE_WIDTH = 595
const PAGE_HEIGHT = 842
const MARGIN = 50

// Colours used on the invoice.
const BRAND_COLOUR = rgb(0.11, 0.33, 0.55)
const LIGHT_COLOUR = rgb(0.92, 0.95, 0.98)
const TEXT_COLOUR = rgb(0.15, 0.15, 0.15)
const MUTED_COLOUR = rgb(0.45, 0.45, 0.45)
const WHITE = rgb(1, 1, 1)

// Right edge of each column in the services table.
const QUANTITY_RIGHT = 350
const PRICE_RIGHT = 450
const TOTAL_RIGHT = PAGE_WIDTH - MARGIN - 10

/**
 * Format an amount of money with two decimal places and the currency.
 * @param {*} amount The amount as a Number
 * @returns The formatted text, for example "120.00 QAR"
 */
function formatMoney(amount) {
    return `${Number(amount).toFixed(2)} QAR`
}

/**
 * Draw text so that it ends at the given x position (right aligned).
 * @param {*} page The pdf-lib page to draw on
 * @param {*} text The text to draw
 * @param {*} right The x position where the text should end
 * @param {*} y The y position of the text
 * @param {*} font The embedded font to use
 * @param {*} size The font size
 * @param {*} colour The text colour
 */
function drawRightText(page, text, right, y, font, size, colour) {
    let width = font.widthOfTextAtSize(text, size)
    page.drawText(text, {
        x: right - width, y: y, size: size, font: font, color: colour
    })
}

/**
 * Build a styled PDF invoice for one order using pdf-lib.  The invoice has
 * a coloured header, the customer's details, a table of services and a
 * totals box with the amount payable.
 * @param {*} invoice The invoice information returned by
 * business.generateInvoice() ({order, date, customer, serviceItems,
 * subTotal, minimumAdjustment, delivery, total})
 * @returns The bytes of the PDF file as a Uint8Array
 */
export async function createInvoicePdf(invoice) {
    let pdfDoc = await PDFDocument.create()
    pdfDoc.setTitle(`Invoice ${invoice.order}`)
    let page = pdfDoc.addPage([PAGE_WIDTH, PAGE_HEIGHT])
    let font = await pdfDoc.embedFont(StandardFonts.Helvetica)
    let bold = await pdfDoc.embedFont(StandardFonts.HelveticaBold)
    let right = PAGE_WIDTH - MARGIN

    // Header band with the company name and the word INVOICE.
    page.drawRectangle({
        x: 0, y: PAGE_HEIGHT - 110, width: PAGE_WIDTH, height: 110,
        color: BRAND_COLOUR
    })
    page.drawText('Laundry Order Management', {
        x: MARGIN, y: PAGE_HEIGHT - 60, size: 22, font: bold, color: WHITE
    })
    page.drawText('Wash  |  Dry Clean  |  Delivery', {
        x: MARGIN, y: PAGE_HEIGHT - 82, size: 11, font: font, color: WHITE
    })
    drawRightText(page, 'INVOICE', right, PAGE_HEIGHT - 66, bold, 28,
        WHITE)

    // Customer details on the left, invoice details on the right.
    let y = PAGE_HEIGHT - 150
    page.drawText('BILL TO', {
        x: MARGIN, y: y, size: 10, font: bold, color: BRAND_COLOUR
    })
    drawRightText(page, 'INVOICE DETAILS', right, y, bold, 10,
        BRAND_COLOUR)
    y -= 18
    let customerLines = [
        invoice.customer.name,
        invoice.customer.address,
        invoice.customer.email,
        invoice.customer.phone
    ]
    let detailLines = [
        `Order No: ${invoice.order}`,
        `Order Date: ${invoice.date}`,
        `Status: ${invoice.status}`
    ]
    let lineNumber = 0
    for (let line of customerLines) {
        let lineFont = font
        if (lineNumber === 0) {
            lineFont = bold
        }
        page.drawText(line, {
            x: MARGIN, y: y - lineNumber * 15, size: 11, font: lineFont,
            color: TEXT_COLOUR
        })
        lineNumber++
    }
    lineNumber = 0
    for (let line of detailLines) {
        drawRightText(page, line, right, y - lineNumber * 15, font, 10,
            TEXT_COLOUR)
        lineNumber++
    }

    // Services table: header row then one row per service.
    y -= 85
    page.drawRectangle({
        x: MARGIN, y: y - 8, width: right - MARGIN, height: 26,
        color: BRAND_COLOUR
    })
    page.drawText('SERVICE', {
        x: MARGIN + 10, y: y, size: 10, font: bold, color: WHITE
    })
    drawRightText(page, 'QTY', QUANTITY_RIGHT, y, bold, 10, WHITE)
    drawRightText(page, 'UNIT PRICE', PRICE_RIGHT, y, bold, 10, WHITE)
    drawRightText(page, 'AMOUNT', TOTAL_RIGHT, y, bold, 10, WHITE)
    y -= 28
    let rowNumber = 0
    for (let item of invoice.serviceItems) {
        if (rowNumber % 2 === 1) {
            page.drawRectangle({
                x: MARGIN, y: y - 8, width: right - MARGIN, height: 24,
                color: LIGHT_COLOUR
            })
        }
        page.drawText(item.service, {
            x: MARGIN + 10, y: y, size: 11, font: font, color: TEXT_COLOUR
        })
        drawRightText(page, `${item.quantity} ${item.unit}`,
            QUANTITY_RIGHT, y, font, 11, TEXT_COLOUR)
        drawRightText(page, formatMoney(item.price), PRICE_RIGHT, y, font,
            11, TEXT_COLOUR)
        drawRightText(page, formatMoney(item.lineTotal), TOTAL_RIGHT, y,
            font, 11, TEXT_COLOUR)
        y -= 24
        rowNumber++
    }
    page.drawLine({
        start: { x: MARGIN, y: y + 12 }, end: { x: right, y: y + 12 },
        thickness: 1, color: BRAND_COLOUR
    })

    // Totals box on the right.
    y -= 15
    let totalRows = [
        ['Subtotal', invoice.subTotal],
        ['Minimum charge adjustment', invoice.minimumAdjustment],
        ['Delivery', invoice.delivery]
    ]
    for (let row of totalRows) {
        drawRightText(page, row[0], PRICE_RIGHT, y, font, 11, MUTED_COLOUR)
        drawRightText(page, formatMoney(row[1]), TOTAL_RIGHT, y, font, 11,
            TEXT_COLOUR)
        y -= 20
    }
    y -= 14
    page.drawRectangle({
        x: 300, y: y - 12, width: right - 300, height: 32,
        color: BRAND_COLOUR
    })
    page.drawText('TOTAL PAYABLE', {
        x: 312, y: y, size: 12, font: bold, color: WHITE
    })
    drawRightText(page, formatMoney(invoice.total), TOTAL_RIGHT, y, bold,
        14, WHITE)

    // Footer message.
    page.drawLine({
        start: { x: MARGIN, y: 90 }, end: { x: right, y: 90 },
        thickness: 0.5, color: MUTED_COLOUR
    })
    page.drawText('Thank you for your business! Your laundry is ready for ' +
        'collection or delivery.', {
        x: MARGIN, y: 70, size: 10, font: font, color: MUTED_COLOUR
    })
    page.drawText('Please contact us if you have any questions about this ' +
        'invoice.', {
        x: MARGIN, y: 55, size: 10, font: font, color: MUTED_COLOUR
    })
    return await pdfDoc.save()
}
