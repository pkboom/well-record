# Ontario Well Record

A web page that logs a new water well and makes a data file for Ontario's well record form, 2193E. Adobe Reader loads the file into the form. The technician then validates and signs the form there. The page is not affiliated with the Government of Ontario.

The page has no server and no build step. Entries stay in the browser. After 3 saved records, the page asks the driller to send an email. A driller can reset the count by clearing the browser's data.

The live page adds to two public totals, and sends no entries: visitors and saved records.

To use the page, open `index.html` in a browser. To run the tests, run `node --test test/*.test.js`.
