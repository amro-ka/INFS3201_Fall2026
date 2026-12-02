# A2 - Prompts given to the LLM (Claude) to restyle the invoice

The hand generated `invoice.js` (commit "A5 Part A1") was given to the LLM with these prompts.
Only the prompts are listed, not the responses.

## Prompt 1
Here is my pdf-lib invoice code (invoice.js). Make the invoice look like a professional invoice:
a coloured header with the company name, the customer's "bill to" details and the invoice details
side by side, a services table with a header row, alternating row shading and right aligned
quantities and amounts, and a highlighted total payable. Keep using only pdf-lib (no other PDF
library), do not use array callback methods such as .map(), .filter() or .forEach(), use 4 space
indentation, keep lines under 80 characters and put a comment on every function.

## Prompt 2
Show the unit of each service next to the quantity (for example "3.5 kg" or "2 item").

## Prompt 3
The TOTAL PAYABLE box overlaps the Delivery line above it. Add some space above the box.
