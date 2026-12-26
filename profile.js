const supabaseClient = window.foodieSupabase;
const profileForm = document.getElementById("profile-form");
const fullNameInput = document.getElementById("full-name");
const profileSave = document.getElementById("profile-save");
const profileStatus = document.getElementById("profile-status");
const ordersStatus = document.getElementById("orders-status");
const orderList = document.getElementById("order-list");
const refreshOrdersButton = document.getElementById("refresh-orders");
let currentUser = null;

function setProfileStatus(message, type = "info") {
    profileStatus.textContent = message;
    profileStatus.className = `profile-status ${type}`;
}

function renderUserProfile(user) {
    const fullName = (user.user_metadata || {}).full_name || "";
    const contact = user.email || user.phone || "Contact not available";

    fullNameInput.value = fullName;
    document.getElementById("profile-display-name").textContent = fullName || "Foodie user";
    document.getElementById("profile-contact").textContent = contact;
    document.getElementById("profile-account-type").textContent =
        user.phone ? "Mobile account" : "Email account";
    document.getElementById("profile-avatar").textContent =
        (fullName || contact).charAt(0).toUpperCase();
}

function renderOrders(orders) {
    orderList.replaceChildren();

    if (orders.length === 0) {
        const empty = document.createElement("p");
        empty.className = "empty-orders";
        empty.textContent = "No orders yet. Your completed orders will appear here.";
        orderList.appendChild(empty);
        return;
    }

    orders.forEach(order => {
        if (
            !Array.isArray(order.items) ||
            order.items.length === 0 ||
            order.items.some(item =>
                !item.name ||
                !Number.isInteger(item.quantity) ||
                item.quantity < 1 ||
                !Number.isSafeInteger(Number(item.price)) ||
                Number(item.price) < 1
            )
        ) {
            throw new Error(`Order ${order.id} has incomplete item details.`);
        }

        const card = document.createElement("article");
        card.className = "order-card";

        const header = document.createElement("div");
        header.className = "order-card-heading";

        const orderNumber = document.createElement("strong");
        orderNumber.textContent = `Order #${order.id.slice(0, 8)}`;

        const status = document.createElement("span");
        status.className = `order-status ${order.status}`;
        status.textContent = order.status;
        header.append(orderNumber, status);

        const date = document.createElement("p");
        date.className = "order-date";
        date.textContent = new Date(order.created_at).toLocaleString();

        const items = document.createElement("p");
        items.className = "order-items";
        items.textContent = order.items
            .map(item =>
                `${item.quantity} × ${item.name} — ₹${Number(item.price).toLocaleString("en-IN")} each`
            )
            .join(", ");

        const total = document.createElement("p");
        total.className = "order-total";
        total.textContent = `Total: ₹${Number(order.total_amount).toLocaleString("en-IN")}`;

        card.append(header, date);

        const restaurantName = order.items.find(item => item.restaurant)?.restaurant;
        if (restaurantName) {
            const restaurant = document.createElement("p");
            restaurant.className = "order-restaurant";
            restaurant.textContent = restaurantName;
            card.appendChild(restaurant);
        }

        const deliveryDetails = [];
        if (order.delivery_address) {
            deliveryDetails.push(order.delivery_address);
        }
        if (Number.isFinite(order.delivery_latitude) && Number.isFinite(order.delivery_longitude)) {
            deliveryDetails.push(
                `GPS: ${order.delivery_latitude.toFixed(6)}, ${order.delivery_longitude.toFixed(6)}`
            );
            if (Number.isFinite(order.delivery_accuracy_meters)) {
                deliveryDetails.push(`accuracy ±${Math.round(order.delivery_accuracy_meters)} m`);
            }
        }
        if (deliveryDetails.length > 0) {
            const deliveryLocation = document.createElement("p");
            deliveryLocation.className = "order-delivery-location";
            deliveryLocation.textContent = `Delivery location: ${deliveryDetails.join(" · ")}`;
            card.appendChild(deliveryLocation);
        }

        card.append(items, total);
        orderList.appendChild(card);
    });
}

async function loadOrders() {
    if (!supabaseClient || !currentUser) {
        ordersStatus.textContent = "Your session has expired. Please log in again.";
        ordersStatus.className = "orders-status error";
        return;
    }

    refreshOrdersButton.disabled = true;
    ordersStatus.textContent = "Loading your orders...";
    ordersStatus.className = "orders-status";

    try {
        let { data: orders, error } = await supabaseClient
            .from("orders")
            .select("id, items, total_amount, status, created_at, delivery_address, delivery_latitude, delivery_longitude, delivery_accuracy_meters")
            .eq("user_id", currentUser.id)
            .order("created_at", { ascending: false })
            .limit(10);

        const missingDeliveryLocationColumn = error &&
            error.code === "42703" &&
            /column orders\.(delivery_address|delivery_latitude|delivery_longitude|delivery_accuracy_meters) does not exist/i.test(error.message);

        if (missingDeliveryLocationColumn) {
            ({ data: orders, error } = await supabaseClient
                .from("orders")
                .select("id, items, total_amount, status, created_at")
                .eq("user_id", currentUser.id)
                .order("created_at", { ascending: false })
                .limit(10));

            if (error) {
                throw error;
            }

            renderOrders(orders);
            ordersStatus.textContent = "Your orders are shown, but delivery locations are not enabled yet. Run the updated supabase_setup.sql in Supabase SQL Editor.";
            ordersStatus.className = "orders-status warning";
            return;
        }

        if (error) {
            throw error;
        }

        renderOrders(orders);
        ordersStatus.textContent = "";
    } catch (error) {
        orderList.replaceChildren();
        ordersStatus.textContent = `Could not load your orders: ${error.message}`;
        ordersStatus.className = "orders-status error";
    } finally {
        refreshOrdersButton.disabled = false;
    }
}

refreshOrdersButton.addEventListener("click", loadOrders);

profileForm.addEventListener("submit", async event => {
    event.preventDefault();

    if (!supabaseClient || !currentUser) {
        setProfileStatus("Your session has expired. Please log in again.", "error");
        return;
    }

    profileSave.disabled = true;

    try {
        const fullName = fullNameInput.value.trim();
        const { data, error } = await supabaseClient.auth.updateUser({
            data: { full_name: fullName }
        });

        if (error) {
            setProfileStatus(`Could not save your profile: ${error.message}`, "error");
            return;
        }

        currentUser = data.user;
        renderUserProfile(currentUser);
        setProfileStatus("Profile updated.", "success");
    } catch (error) {
        setProfileStatus(`Could not save your profile: ${error.message}`, "error");
    } finally {
        profileSave.disabled = false;
    }
});

document.getElementById("profile-signout").addEventListener("click", async () => {
    if (!supabaseClient) {
        window.location.replace("login.html");
        return;
    }

    try {
        const { error } = await supabaseClient.auth.signOut();

        if (error) {
            setProfileStatus(`Could not sign out: ${error.message}`, "error");
            return;
        }

        window.location.replace("index.html");
    } catch (error) {
        setProfileStatus(`Could not sign out: ${error.message}`, "error");
    }
});

async function initializeProfile() {
    if (!supabaseClient) {
        setProfileStatus(window.foodieSupabaseConfigError, "error");
        return;
    }

    try {
        const { data, error } = await supabaseClient.auth.getSession();

        if (error) {
            throw error;
        }

        if (!data.session) {
            window.location.replace("login.html?next=profile");
            return;
        }

        currentUser = data.session.user;
        renderUserProfile(currentUser);
        await loadOrders();
    } catch (error) {
        setProfileStatus(`Could not load your profile: ${error.message}`, "error");
    }
}

initializeProfile();
