# Evidence PDF checklist (delete this file after building the PDF)

Put these in one evidence PDF in this folder:

1. A1 - `A1-invoice-hand-generated.pdf` (say it is the hand generated version).
2. A2 - The prompts from `A2-LLM-prompts.md` and `A2-invoice-LLM-generated.pdf`.
3. A3 - Screenshot of the invoice email in the Ethereal inbox with the PDF attachment.
4. B - Screenshots: customer dashboard with the photo, a rejected PNG, a rejected file over 2 MB,
   the replaced photo, staff search results by phone showing the photo.
5. C - Screenshots from the browser:
   - Logged out, open `/pickup-photo/<customer _id>` -> redirected to login.
   - Logged in as a customer, open another customer's `/pickup-photo/<_id>` -> Access Denied.
   - Logged in as staff, open any customer's photo -> photo shown.
   - Open `/photos/<file>.jpg` -> Page Not Found (no public static access).
   - Logged out, try `POST /pickup-photo` (or open the dashboard) -> login page.
