# Foodie-App
A responsive food delivery web application built using HTML, CSS, and JavaScript, featuring food categories, search, shopping cart, and an easy-to-use interface.
# Foodie

Foodie is a responsive food-ordering web app built with HTML, CSS, JavaScript, and Supabase. Customers can browse restaurant menus, search dishes, manage a cart, and place orders. Restaurant partners can apply to join and, after manual approval, manage their menu and orders.

## Features

- Search dishes and restaurants, filter by menu category, and sort by price.
- Browse menu items and restaurant information loaded from Supabase.
- Add and update cart items, then check out from one or more restaurants. Checkout creates a separate order for each restaurant.
- Choose a delivery address or explicitly share the browser's GPS coordinates.
- Create an account, sign in, and view order history.
- Apply to become a restaurant partner. An admin reviews applications and assigns approved accounts.
- Restaurant partners can add or edit dishes, mark them unavailable, review delivery details, and move orders through accepted, preparing, and delivered statuses.
- View basic order counts and order value. This is informational only; the app does not process payments or payouts.

Foodie Fresh and Dine out are preview sections and are not currently available for ordering or reservations.

## Technology

- Front end: HTML, CSS, and vanilla JavaScript
- Backend: Supabase Auth and PostgreSQL, called through Supabase RPC functions
- Local web server: Python's built-in HTTP server

## Run locally

1. Install Python 3 and create a Supabase project.
2. Copy `supabase-config.example.js` to `supabase-config.js`. Set the Supabase project URL and the `anon` / publishable key in the copied file.
3. Run the complete `supabase_setup.sql` script in the Supabase SQL Editor.
4. Add `http://localhost:8000/index.html` to the allowed redirect URLs in Supabase Authentication settings.
5. From this folder, start the app:

   ```powershell
   py -m http.server 8000
   ```

   Or double-click `Start Foodie.bat`.

6. Open [http://localhost:8000/index.html](http://localhost:8000/index.html).

Authentication and checkout require using the local web server or an HTTPS deployment. Opening `index.html` directly with `file://` only supports the public menu preview.

For database migration details, checkout troubleshooting, delivery locations, and restaurant-partner approval, see [SUPABASE_SETUP.md](./SUPABASE_SETUP.md).

## Configuration and security

- `supabase-config.js` is intentionally excluded from Git. Do not commit project credentials.
- Use only the Supabase `anon` / publishable key in this browser app. Never put a `service_role` key in front-end code.
- The SQL setup uses database functions and row-level security for order and restaurant access.
- Sample menu items and prices are for demonstration; verify restaurant details before accepting real orders.

## Project files

- `index.html`, `script.js`, and `style.css`: customer storefront
- `login.html` and `login.js`: sign-in and account creation
- `profile.html` and `profile.js`: customer profile and order history
- `restaurant.html` and `restaurant.js`: restaurant-partner portal
- `supabase_setup.sql`: database schema, security policies, and RPC functions
- `Foodie images/`: food photography used by the app

The food images are sourced from Unsplash; see the image credits in [SUPABASE_SETUP.md](./SUPABASE_SETUP.md).
