import { PDFDocument, StandardFonts } from 'pdf-lib'

/**
 * Build a PDF invoice for one order using pdf-lib.  The invoice is plain
 * text written one line at a time from the top of an A4 page.
 * @param {*} invoice The invoice information returned by
 * business.generateInvoice() ({order, date, customer, serviceItems,
 * subTotal, minimumAdjustment, delivery, total})
 * @returns The bytes of the PDF file as a Uint8Array
 */
export async function createInvoicePdf(invoice) {
    let pdfDoc = await PDFDocument.create()
    let page = pdfDoc.addPage([595, 842])
    let font = await pdfDoc.embedFont(StandardFonts.Helvetica)
    let left = 50
    let y = 790

    page.drawText('INVOICE', { x: left, y: y, size: 20, font: font })
    y -= 35
    let lines = [
        `Order Number: ${invoice.order}`,
        `Order Date: ${invoice.date}`,
        '',
        `Customer: ${invoice.customer.name}`,
        `Email: ${invoice.customer.email}`,
        `Phone: ${invoice.customer.phone}`,
        `Address: ${invoice.customer.address}`,
        '',
        'Service / Quantity / Price / Line Total'
    ]
    for (let item of invoice.serviceItems) {
        lines.push(`${item.service} / ${item.quantity} / ` +
            `${item.price} QAR / ${item.lineTotal} QAR`)
    }
    lines.push('')
    lines.push(`Subtotal: ${invoice.subTotal} QAR`)
    lines.push(`Minimum Charge Adjustment: ${invoice.minimumAdjustment} QAR`)
    lines.push(`Delivery: ${invoice.delivery} QAR`)
    lines.push(`Total Amount Payable: ${invoice.total} QAR`)

    for (let line of lines) {
        page.drawText(line, { x: left, y: y, size: 12, font: font })
        y -= 18
    }
    return await pdfDoc.save()
}
