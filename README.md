# Assignment 1
The solution provided for assignment 1 is somewhat sketchy!  This was done on purpose so that there will be a bit more work to be done for the students who use this as a starting point for Assignment 2

# Assignment 2
It should be closer to a good design. We specifically loaded the .env variables at the start of the
application and just used them in the business layer.  To be honest we really wouldn't use a 
.env file for business configuration but might consider a json file instead.  The .env file is excellent for things that would actually change depending on the deployment location such as the port number, the ip address, the URL if it is needed, etc.  We included the .env this time just as a demonstration of what we could use it for.

# Assignment 3

## Part 1: MongoDB persistence
The JSON-file persistence layer has been replaced with MongoDB using the official `mongodb` driver.
The application no longer reads `customers.json`, `services.json` or `orders.json`; those files are
only kept so the database can be populated during development.

- Database: `infs3201_fall2026`
- Collections: `customers`, `services`, `orders` (same document structure as the JSON files)
- The connection string is stored in `.env` as `MONGODB_URI`. A copy of the `.env` contents is in
  `env-sample` and `.env.example`.

### Setting up the database
1. Start MongoDB (or use the connection string for your own server in `.env`).
2. In MongoDB Compass, create the database `infs3201_fall2026` with the collections `customers`,
   `services` and `orders`.
3. Import each JSON file into the matching collection (Add Data > Import JSON or CSV file).

### Indexes
The following indexes were created in MongoDB Compass (Indexes tab > Create Index) on the fields
the application searches on. No code is used to create them.

| Collection  | Index field  | Options | Used by |
|-------------|--------------|---------|---------|
| `customers` | `customerId` | unique  | Find Customer (`findOne`), customer names on the Orders page (`$in`) |
| `services`  | `serviceId`  | unique  | Looking up a service's price (`findOne`) |
| `orders`    | `orderId`    | unique  | Update Status (`findOne`, `updateOne`), sorting the Orders page, next order ID |
| `orders`    | `customerId` | -       | All orders for one customer (`find`) |

## Part 2: Web front end
The console interface has been replaced with an Express + express-handlebars web application.
The Express app, Handlebars views/layout and `public/style.css` form the presentation layer and only
call `business.js`, which in turn is the only module that calls `persistence.js`.

Run with `npm install` then `node app.js` and open http://127.0.0.1:8000

| Page | URL |
|------|-----|
| Landing page (nav menu in the layout) | `/` |
| Laundry services | `/services` |
| Find customer form / results | `/customer`, `/find-results?customer_id=C001` |
| All orders | `/orders` |
| Update order status (POST then redirect to `/orders`) | `/update-status?order=O001` |

There is no client-side JavaScript and no inline styling.

# Assignment 4

## Part 1: Find Customer by phone
The Find Customer form searches by phone number (`/find-results?phone=5512-4837`).

## Part 2: MongoDB identifiers
`db_transform.js` was run once against the database (see `db_conversion.md`). The application ids
`customerId`, `serviceId` and `orderId` no longer exist on customers, services and orders; every
record is identified by its MongoDB `_id`, and orders refer to their customer and services by `_id`.
The script dropped the unique indexes on the removed fields. The remaining indexes are:

| Collection  | Index field  | Used by |
|-------------|--------------|---------|
| `orders`    | `customerId` | All orders for one customer |

## Parts 3 to 6: Logins and sessions
- Customers have a plain text `password` field and shop staff are in the `staff_users` collection
  (email and password only). All logins are listed in `users.md`.
- `/login` checks the customers and then the staff users. Sessions are stored in the `sessions`
  collection (`sessionKey`, `expiry`, `data`) and the key is kept in an http-only `session` cookie.
  express-session is not used; `cookie-parser` only reads the cookie.
- Sessions use a 10 minute sliding window: every request moves the expiry 10 minutes forward.
- Customers go to `/customer-dashboard` (their own orders). Their menu is Dashboard, Services, Logout.
- Staff go to `/staff-dashboard` (all orders, Update Status). Their menu is Services, Dashboard,
  Search Customers, Logout. `/staff-dashboard`, `/customer`, `/find-results` and `/update-status`
  redirect anyone who is not logged in as staff to `/login`.

| Page | URL | Who |
|------|-----|-----|
| Landing page | `/` | everyone |
| Services | `/services` | everyone |
| Login / Logout | `/login`, `/logout` | everyone |
| Customer dashboard | `/customer-dashboard` | customers |
| Staff dashboard | `/staff-dashboard` | staff |
| Search customers by phone | `/customer`, `/find-results?phone=5512-4837` | staff |
| Update order status (PRG back to the staff dashboard) | `/update-status?order=<order _id>` | staff | Missing or invalid customer and order IDs
display a message instead of crashing the application.

# Assignment 5

New packages: `pdf-lib`, `nodemailer` and `express-fileupload`.

## Part A: PDF invoice and email
- `invoice.js` builds the invoice with pdf-lib from the information returned by
  `business.generateInvoice()` (order number, customer details, services, quantities, prices,
  subtotal, minimum charge adjustment, delivery and total, all calculated by the business layer).
- `business.createInvoice()` saves the PDF in the `invoices` folder (ignored by git).
- When an order changes from **Washing** to **Ready**, `business.updateOrderStatus()` calls
  `business.sendInvoiceEmail()`, which emails the invoice as an attachment to the order's customer
  using `mailer.js` (Nodemailer). The Ethereal link to the message is printed in the console. If the
  email fails, the status change is kept and the error is logged.
- SMTP settings are in `.env` (`SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`,
  `EMAIL_FROM`). Create a free test account at https://ethereal.email and copy its details there.
- `computeSubTotals()` now only adds a minimum charge adjustment when the subtotal is below the
  minimum charge (it used to subtract money from larger orders).

## Part B: Pickup location photo
- Customers upload or replace one JPG photo (maximum 2 MB) from `/customer-dashboard`
  (POST `/pickup-photo`, express-fileupload). The file name, extension, MIME type and the JPG file
  signature are all checked.
- Photos are saved in the `photos` folder with a random server generated name
  (`<uuid>.jpg`). The customer document stores the file name in `pickupPhoto`. When a photo is
  replaced, the old file is deleted.
- The photo is shown (at most 200px wide) on the customer dashboard, on the staff search results
  (`/find-results?phone=...`) and on the staff Update Status page for the customer's order.

## Part C: Access control
Photos are only sent by `GET /pickup-photo/:customerId`:

| Who | Result |
|-----|--------|
| Not logged in | Redirected to `/login` |
| Customer, own photo | Photo is shown |
| Customer, another customer's photo | 403 Access Denied |
| Staff | Any customer's photo is shown |

The `photos` folder is not inside `public`, so `/photos/<file>.jpg` and `/<file>.jpg` return 404.
Only logged in customers can upload (`POST /pickup-photo` redirects others to `/login`). Photo
responses are sent with `Cache-Control: private, no-store` so the browser does not keep a copy after
logging out.
