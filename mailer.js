import nodemailer from 'nodemailer'

// Nodemailer transporter, created the first time an email is sent.
let transporter = null

/**
 * Get the Nodemailer transporter, creating it the first time it is needed.
 * The SMTP settings are read from the .env file (SMTP_HOST, SMTP_PORT,
 * SMTP_SECURE, SMTP_USER and SMTP_PASS) so nothing is hardcoded.
 * @returns The Nodemailer transporter
 */
function getTransporter() {
    if (!transporter) {
        transporter = nodemailer.createTransport({
            host: process.env.SMTP_HOST,
            port: Number(process.env.SMTP_PORT),
            secure: process.env.SMTP_SECURE === 'true',
            auth: {
                user: process.env.SMTP_USER,
                pass: process.env.SMTP_PASS
            }
        })
    }
    return transporter
}

/**
 * Send an email.  The sender address is EMAIL_FROM from the .env file.
 * @param {*} to The email address of the recipient
 * @param {*} subject The subject line
 * @param {*} text The plain text body of the email
 * @param {*} html The HTML body of the email
 * @param {*} attachments A list of Nodemailer attachments
 * ({filename, content, contentType})
 * @returns The Ethereal URL where the sent message can be viewed, or null
 * when the SMTP server is not Ethereal
 */
export async function sendEmail(to, subject, text, html, attachments) {
    let info = await getTransporter().sendMail({
        from: process.env.EMAIL_FROM,
        to: to,
        subject: subject,
        text: text,
        html: html,
        attachments: attachments
    })
    let previewUrl = nodemailer.getTestMessageUrl(info)
    if (!previewUrl) {
        return null
    }
    return previewUrl
}
