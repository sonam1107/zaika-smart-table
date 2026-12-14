# Zaika Smart Table

> ⚠️ **Status: demo prototype (work in progress).**
> **Works:** secret QR link per table, menu with categories, cart (kept after reload), orders,
> waiter calls, live staff floor map, staff-confirmed payment, admin menu + QR codes.
> **Planned:** MongoDB, real payments (Razorpay), owner login, deployment. See [Planned next](#planned-next).

QR-code restaurant ordering app. Customers scan a table QR, see the menu, order, call the waiter,
split the bill and pay. Staff see a live floor map. Admin manages the menu and prints table QR codes.

**Tech:** React (Vite) + React Router, Node.js + Express, Socket.io (live updates), JSON file database.

## Screenshots

**Customer (phone, opened by scanning the table QR code)**

| Menu | Dish options | Cart |
|:---:|:---:|:---:|
| <img src="docs/screenshots/1-customer-menu.png" width="230" alt="Menu with categories and search"> | <img src="docs/screenshots/2-dish-options.png" width="230" alt="Dish popup with allergens, spice level and size"> | <img src="docs/screenshots/3-cart.png" width="230" alt="Cart with quantities and total"> |

| Call waiter | Bill: split, tip, pay |
|:---:|:---:|
| <img src="docs/screenshots/4-call-waiter.png" width="230" alt="Call waiter, water, napkins or bill"> | <img src="docs/screenshots/5-bill-split-tip.png" width="230" alt="Bill with split, tip and UPI, cash or card"> |

**Staff and admin**

| Staff: live floor map | Admin: menu + table QR codes |
|:---:|:---:|
| <img src="docs/screenshots/6-staff-live.png" width="360" alt="Staff screen with live floor map, waiter calls, payment to confirm and kitchen orders"> | <img src="docs/screenshots/7-admin-qr.png" width="300" alt="Admin screen to add and delete dishes, with a QR code for every table"> |

The staff screen updates instantly (Socket.io) when a customer orders, calls the waiter or asks to pay.
A bill is only marked paid after staff press **Payment received**.

## Run on your computer (localhost)

You need Node.js 18 or newer.

Terminal 1 (server):

    cd server
    npm install
    npm start

Terminal 2 (website):

    cd client
    npm install
    npm run dev

Open http://localhost:5173

| Page | Link |
|------|------|
| Customer (table 5) | open Admin → click **Open ↗** under the Table 5 QR code |
| Staff floor map | http://localhost:5173/staff |
| Admin (menu + QR) | http://localhost:5173/admin |

Staff/Admin password: `zaika123`  (change with `STAFF_PASSWORD=yourpassword npm start`)

Each table's QR link has a secret code (for example `/t/5?k=a3f9c2`), so nobody can order or pay for another
table by changing the number. The codes are made on first start and saved in `server/data.json`.

Paying: the customer chooses UPI / Cash / Card and taps Pay. The bill is only marked paid when staff
press **Payment received** on the staff screen.

Try it: open the customer page and the staff page in two windows. Order a dish, press the bell,
and watch the staff screen change instantly.

## Put it online (one server)

    cd client && npm run build
    cd ../server && npm start

The server now also serves the website from `client/dist` on http://localhost:5000.
Host it on Render, Railway or a VPS. Set `STAFF_PASSWORD` there.

## Folders

    server/index.js        all APIs, live updates, data.json database
    client/src/pages/      Customer, Staff, Admin, Login screens
    client/src/api.js      helper for talking to the server
    docs/screenshots/      images used in this README

## Planned next

1. Move data.json to MongoDB (so many restaurants can use it).
2. Add a restaurant login for each owner (multi-restaurant support).
3. Connect real payments (Razorpay) in the /api/pay route.
4. Add a Hindi menu and your own brand name and logo.
