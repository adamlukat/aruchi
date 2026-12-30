ARUCHI: WEBSITE AND BRAND FILES

website/   The full site. index.html is the page to open.
brand/     Brand book (PDF), logos, prints and cloth images.


RUNNING THE WEBSITE

Upload everything inside website/ to any web host, keeping the files together.
Double-clicking index.html will not work: browsers block the 3D view and the
scripts when a page is opened straight from a folder.

To try it on your own computer, open a terminal in website/ and run:
    python3 -m http.server 8000
Then visit http://localhost:8000


WHAT WORKS ON YOUR OWN HOST

Works:       the shop, the 3D trouser, the bag and checkout form, and the
             customer account (orders are kept in that visitor's browser only).
Does not:    the admin dashboard and shared orders. These use the storage on
             claude.ai, so on another host Admin stays locked and orders do not
             reach you. They need a database and sign-in to be connected first.
             All of that code is in one file, store.js.


WHICH FILE DOES WHAT

index.html   Page content and shop styles
shop.js      Bag and checkout
account.js   Customer dashboard
admin.js     Admin dashboard
store.js     Saving and loading. Starting price, sizes and stock are at the top
dash.css     Styles for both dashboards
viewer.js    The 3D view
trouser.json, fabric.webp, fabric-small.webp   The 3D trouser and its print
three.js, orbit.js   Three.js 3D library (MIT licence, threejs.org)

The typeface, Familjen Grotesk, loads from Google Fonts.
The price, sizes and stock are samples until you change them.
