# Foodie Supabase setup

The login and order flow uses Supabase Auth and a PostgreSQL database.

1. Create a Supabase project.
2. In the SQL Editor, run the full, updated `supabase_setup.sql`. If you already ran an earlier version, run the complete file again to add restaurant routing, split-order checkout, delivery-location fields, and partner-portal functions. The script asks PostgREST to refresh its schema cache.
3. Copy `supabase-config.example.js` to `supabase-config.js`. In **Project Settings → API**, fill in the project URL and the `anon` / publishable key. The local config is ignored by Git so credentials are not pushed. Never put a `service_role` key in this front-end project.
4. In **Authentication → URL Configuration**, add `http://localhost:8000/index.html` to the allowed redirect URLs.
5. Start the local web server by double-clicking `Start Foodie.bat` in the `food app` folder. Alternatively, run:

   ```powershell
   py -m http.server 8000
   ```

6. Open `http://localhost:8000/index.html`. Users can create an account, log in, add food, and place an authenticated order. Keep the server window open while using the app.

Use the `http://localhost:8000` address for sign-in, checkout, order history, and restaurant approval. Opening `index.html` directly with `file://` can show the public menu preview, but authentication and orders require the web server so all app pages share the same origin.

The storefront reads dish names, categories, restaurant labels, availability, and prices from `food_items`. The database is the single source of truth. Restaurant routing uses `food_items.restaurant_id`; keep its `restaurant` label consistent with the matching row in `restaurants`. Checkout uses `place_orders` to create one order per restaurant in a single transaction, recalculating prices and saving each order's item/price/restaurant snapshot. Each restaurant receives only its own order in the partner dashboard. Approved operators can add and edit their dishes in that dashboard; database functions restrict edits to their assigned restaurant. The setup seed inserts sample dishes only when their IDs are new, so rerunning setup won't overwrite existing menu edits. The sample menu and prices are examples; confirm actual restaurant details with each restaurant before accepting real customer orders.

## Checkout setup error

The current checkout calls `public.place_orders(p_items jsonb, p_delivery_location jsonb)`. If the app reports that checkout setup is out of date, run this check in Supabase SQL Editor in the **same project** configured in `supabase-config.js`:

```sql
select p.oid::regprocedure as function_signature,
       pg_get_function_arguments(p.oid) as arguments,
       has_function_privilege('authenticated', p.oid, 'EXECUTE') as authenticated_can_execute
from pg_proc as p
join pg_namespace as n on n.oid = p.pronamespace
where n.nspname = 'public'
    and p.proname = 'place_orders';
```

The result should include `place_orders(jsonb,jsonb)`, arguments `p_items jsonb, p_delivery_location jsonb`, and `authenticated_can_execute = true`. If it does not, run the **complete** updated `supabase_setup.sql` and address the first SQL error it reports. If the function and permission are correct, refresh the schema cache in SQL Editor:

```sql
notify pgrst, 'reload schema';
```

Wait briefly, then hard-refresh the app page. Also confirm the project URL in `supabase-config.js` belongs to the same Supabase project where you ran the setup.

## Delivery location

Before checkout, customers can enter a delivery address or explicitly press **Use my GPS location**. The browser requests location permission only after that button is pressed. GPS coordinates and the browser-reported accuracy are displayed directly; the app does not send coordinates to a mapping or geocoding service. GPS generally requires `localhost` or an HTTPS site. Customers can also use an address without GPS.

The selected location stays in the current browser tab while the customer signs in and checks out. It is saved on each resulting restaurant order and shown in both the customer's order history and the assigned restaurant's dashboard. Restaurants receive only the location attached to their own order. Customers can update or clear the saved location from the storefront.

## Restaurant partner applications and approval

1. The restaurant operator creates and confirms a Foodie account, then opens `http://localhost:8000/restaurant.html` and submits the restaurant application. Applications are private to the partner account and start as `pending`.
2. Review pending applications in Supabase **SQL Editor**. Replace the example email as needed:

   ```sql
   select application.user_id, auth_user.email,
          application.restaurant_name, application.contact_name,
          application.contact_phone, application.cuisine_type,
          application.restaurant_address
   from public.restaurant_applications as application
   join auth.users as auth_user on auth_user.id = application.user_id
   where application.status = 'pending'
   order by application.created_at;
   ```

3. After verification, approve the application and create or link its restaurant. Replace the UUID below with the reviewed `user_id`:

   ```sql
   begin;

   insert into public.restaurants (name)
   select restaurant_name
   from public.restaurant_applications
   where user_id = 'APPLICATION_USER_UUID'::uuid
       and status = 'pending'
   on conflict (name) do nothing;

   insert into public.restaurant_staff (user_id, restaurant_id)
   select application.user_id, restaurant.id
   from public.restaurant_applications as application
   join public.restaurants as restaurant
       on restaurant.name = application.restaurant_name
   where application.user_id = 'APPLICATION_USER_UUID'::uuid
       and application.status = 'pending'
   on conflict (user_id) do update
   set restaurant_id = excluded.restaurant_id;

   update public.restaurant_applications
   set status = 'approved',
       review_notes = null,
       reviewed_at = now()
   where user_id = 'APPLICATION_USER_UUID'::uuid
       and status = 'pending';

   commit;
   ```

   To reject an application instead, set its status to `rejected`, add a `review_notes` message, and set `reviewed_at = now()`. Rejected applicants can edit and resubmit. These review actions are intentionally manual; the browser cannot approve or assign accounts.
4. The operator refreshes or reopens the partner page. They can add/edit menu items, mark dishes unavailable without deleting them, accept/reject new orders, move accepted orders to preparing, and mark preparing orders delivered. Order counts and order value are informational only; value excludes rejected/cancelled orders and is not a payment, settlement, or payout balance.

Restaurant access is checked in database functions; operators can only see orders and menu items routed to their assigned restaurant. A cart may contain dishes from multiple restaurants; checkout creates a separate order for each restaurant. The cart shows the restaurant name beside every dish and includes a clear-cart action.

If email confirmation is enabled in Supabase, users must confirm their email before logging in.

To enable mobile-number accounts, turn on **Phone** under **Authentication → Providers** and configure an SMS provider in Supabase. Phone sign-in sends a one-time SMS code; a new phone number creates an account, while an existing number signs in. SMS provider setup may require paid credentials and charges. If the app reports “Unsupported phone provider,” this Supabase setting is not enabled/configured yet. Enter SMS-provider credentials only in Supabase, never in the front-end files.

The profile page saves the user's display name in Supabase Auth user metadata and lists their latest orders. The storefront's **My orders** link and the checkout confirmation both open this section. Order visibility is restricted by the `orders` table's row-level security policy.

The menu photos are downloaded from [Unsplash](https://unsplash.com/license):

- [Biryani](https://images.unsplash.com/photo-1633945274405-b6c8069047b0)
- [Pizza](https://images.unsplash.com/photo-1513104890138-7c749659a591)
- [Burger](https://images.unsplash.com/photo-1568901346375-23c9450c58cd)
- [Dosa](https://images.unsplash.com/photo-1668236543090-82eba5ee5976)
- [Cake](https://images.unsplash.com/photo-1578985545062-69928b1d9587)
- [Rolls](https://images.unsplash.com/photo-1626700051175-6818013e1d4f)
